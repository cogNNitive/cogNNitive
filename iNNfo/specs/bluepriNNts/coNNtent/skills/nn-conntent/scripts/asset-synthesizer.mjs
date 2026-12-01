#!/usr/bin/env node

/**
 * nn-conntent/scripts/asset-synthesizer.mjs
 *
 * Deterministic TTS and media asset synthesis with content-addressed caching.
 * Every billable call is routed by its Model: the catalog names the Model's Provider and the
 * Provider declares its transport (lib/provider-transport.mjs). A Model whose Provider names a
 * credential that is unset gets a free local placeholder; a catalog whose Providers name no
 * credential at all is refused before the placeholder, because silence there is not "offline",
 * it is a broken catalog that renders as a delivered, voiceless video.
 * Measures audio duration via ffprobe (with a provider-reported duration fallback).
 *
 * Zero external mandatory runtime dependencies. ESM module.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CacheManager } from './cache-manager.mjs';
import { SpendGuard, loadGuard, isSystemVoice, assertModelAllowed } from './lib/video-guard.mjs';
import { loadMergedCatalog, resolveModel, assertCredentialResolvable } from './lib/catalog.mjs';
import {
  providerRoute,
  envKeyFor,
  declaredEnvKeys,
  taskIdOf,
  jobStateOf,
  statusOf,
  outputUrlOf,
} from './lib/provider-transport.mjs';
import { resolveRegisteredVoice, mapTtsLanguage } from './lib/tts-options.mjs';
import { resolve } from './lib/cascade.mjs';
import { buildAvatarRequest } from './lib/avatar-request.mjs';
import { estimateCallUsd, resolveModelId } from './asset-cost-estimator.mjs';
import { probeDuration, probeVideoSize } from './lib/media-duration.mjs';
import { defaultResolutionFor, checkAvatarClip } from './lib/avatar-jobs.mjs';
import { parseImageSize } from './lib/image-options.mjs';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = null;
}

/**
 * @typedef {Object} AssetSynthesisResult
 * @property {string} assetPath Full filesystem path to the asset
 * @property {string} sha256 Content-derived hash
 * @property {boolean} fromCache Whether the asset was served from cache
 * @property {number} [durationSeconds] Measured duration for audio/video assets
 * @property {number} fileSizeBytes Size in bytes
 */

/**
 * Measures audio duration in seconds with `ffprobe`, falling back to a provider-reported
 * duration. Never throws: `seconds` is 0 when the duration is unknown, and `error` says why
 * (missing file, no ffprobe, unmeasurable).
 * @param {string} filePath
 * @param {{ run?: Function, providerSeconds?: number, onError?: (message: string) => void }} [deps] Injectable seams for tests.
 * @returns {Promise<{ seconds: number, error?: string }>}
 */
export async function probeAudioDurationDetailed(filePath, deps = {}) {
  const { seconds, error } = await probeDuration(filePath, deps);
  return error ? { seconds, error } : { seconds };
}

/**
 * Seconds only (0 when unknown). The reason for a 0 is passed to `deps.onError` when given.
 * @param {string} filePath
 * @param {Parameters<typeof probeAudioDurationDetailed>[1] & { onError?: (message: string) => void }} [deps]
 * @returns {Promise<number>}
 */
export async function probeAudioDuration(filePath, deps = {}) {
  const { seconds, error } = await probeAudioDurationDetailed(filePath, deps);
  if (error && deps.onError) deps.onError(error);
  return seconds;
}

/**
 * Raised when a provider call fails AFTER it may have been billed (HTTP error, failed task,
 * poll timeout, empty output). The task id is kept so the user can look the job up instead of
 * paying for a blind retry. Nothing is cached and no other provider is tried.
 */
export class BillingFailureError extends Error {
  /**
   * @param {string} message
   * @param {{ taskId?: string, timedOut?: boolean, retryable?: boolean, mayHaveBeenBilled?: boolean, preTask?: boolean }} [info]
   *   `retryable`: resumable with the task id; `preTask`: rejected before any task existed (nothing billed);
   *   `mayHaveBeenBilled`: the request may have reached the provider.
   */
  constructor(message, { taskId, timedOut = false, retryable = false, mayHaveBeenBilled = false, preTask = false } = {}) {
    super(message);
    this.name = 'BillingFailureError';
    this.taskId = taskId;
    this.timedOut = timedOut;
    this.retryable = retryable;
    this.mayHaveBeenBilled = mayHaveBeenBilled;
    this.preTask = preTask;
  }
}

/** Journal status for a failed avatar job (see lib/pending-predictions.mjs). */
function journalStatus(err) {
  if (err.timedOut) return 'timeout';
  if (err.preTask || err.notSubmitted) return 'submit-rejected';
  if (!err.taskId) return err.mayHaveBeenBilled ? 'submit-uncertain' : 'failed';
  return err.retryable ? 'failed-after-submit' : 'failed';
}

export class AssetSynthesizer {
  /**
   * @param {Object} [options]
   * @param {CacheManager} [options.cacheManager]
   * @param {{ models: object, providers: object }} [options.catalog] Merged model catalog (defaults to the guard root's).
   * @param {SpendGuard} [options.guard] Spend guard. Without one the synthesizer FAILS CLOSED: billable calls are refused.
   * @param {{ image?: string, tts?: string, avatar?: string }} [options.defaultModels] Models used when a call names no provider model.
   * @param {Record<string, Record<string, unknown>>} [options.bags] Cascade bags supplying the fallback model ids (design D10).
   * @param {Record<string, string | undefined>} [options.env] Environment seam (defaults to process.env).
   * @param {typeof fetch} [options.fetch] HTTP seam for tests.
   * @param {(ms: number) => Promise<void>} [options.sleep] Poll-delay seam for tests.
   * @param {() => number} [options.now] Clock seam for tests (bounded polling windows).
   */
  constructor(options = {}) {
    this.env = options.env || process.env;
    this._fetch = options.fetch || ((...args) => globalThis.fetch(...args));
    this._sleep = options.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this._now = options.now || (() => Date.now());
    /** Duration-probe seams (parseMedia, nodeReader, loadModules); tests only. */
    this.probeDeps = options.probeDeps || {};
    this.cacheManager = options.cacheManager || new CacheManager();
    this._catalogValue = options.catalog || null;
    const chosen = Object.fromEntries(Object.entries(options.defaultModels || {}).filter(([, v]) => v));
    // Fallback defaults come from the cascade (design D10), never a constant:
    // the caller passes resolved bags, and an explicit `defaultModels` wins.
    const bags = options.bags || {};
    this.defaultModels = {
      image: chosen.image || resolve('image_model', bags).value || undefined,
      tts: chosen.tts || resolve('voice_model', bags).value || undefined,
      avatar: chosen.avatar || resolve('avatar_model', bags).value || undefined,
    };
    if (options.guard) {
      this.guard = options.guard;
    } else {
      const loaded = loadGuard(process.cwd());
      this.guard = new SpendGuard({ config: loaded.config, root: loaded.root });
    }
    /** @type {Map<string, Promise<AssetSynthesisResult>>} */
    this._inflight = new Map();
    /** @type {Set<string>} Calls already planned in dry-run (a repeat would be a cache hit). */
    this._planned = new Set();
  }

  /** Concurrent identical requests share one provider call. @private */
  _singleFlight(key, fn) {
    const existing = this._inflight.get(key);
    if (existing) return existing;
    const p = Promise.resolve()
      .then(fn)
      .finally(() => this._inflight.delete(key));
    this._inflight.set(key, p);
    return p;
  }

  /** Dry-run only: true when this call was already planned (it would be a cache hit). @private */
  _alreadyPlanned(key) {
    if (!this.guard.dryRun) return false;
    if (this._planned.has(key)) return true;
    this._planned.add(key);
    return false;
  }

  /** Result for a call that was planned, not performed (dry-run). @private */
  _skipped(sha256) {
    return { assetPath: null, sha256, fromCache: false, dryRun: true, fileSizeBytes: 0 };
  }

  /** The merged catalog every call is routed through (loaded once, from the guard root). @private */
  _catalog() {
    if (!this._catalogValue) this._catalogValue = loadMergedCatalog({ domainRoot: this.guard.root });
    return this._catalogValue;
  }

  /**
   * The credential a call to `model` would use: its Provider's `env_key` and value. A model
   * the catalog does not declare is billable as soon as ANY declared provider has a credential,
   * so it reaches the fail-closed refusal in `_routeFor` instead of a silent placeholder.
   * @private
   */
  _credentialFor(model) {
    const envKey = envKeyFor(this._catalog(), model);
    if (envKey) return { envKey, value: this.env[envKey] };
    const any = declaredEnvKeys(this._catalog()).find((k) => this.env[k]);
    return { envKey: null, value: any ? this.env[any] : undefined };
  }

  /**
   * Why no credential resolved, said plainly. Building the label from
   * `envKey || 'no provider credential'` produced "no provider credential is not set", a double
   * negative that hid which variable was actually missing.
   * @private
   */
  _missingCredentialLabel(credential) {
    if (credential.envKey) return `${credential.envKey} is not set`;
    const declared = declaredEnvKeys(this._catalog());
    return declared.length
      ? `no provider credential is set (declare one of ${declared.join(', ')})`
      : 'no provider credential is set';
  }

  /** The catalog Model a call names, or null when the catalog does not declare it. @private */
  _declaredModel(model) {
    try {
      return resolveModel(this._catalog(), model);
    } catch {
      return null;
    }
  }

  /**
   * The provider route of a billable call, resolved BEFORE any spend. The guard's own model
   * check runs first so a blocked or unlisted model keeps its ModelBlockedError; then a model
   * or provider the catalog does not declare is refused (CatalogError). Dry-run plans only:
   * the guard records the call and nothing is routed.
   * @private
   */
  _routeFor(model, { checkGuard = true } = {}) {
    if (this.guard.dryRun) return null;
    if (checkGuard) assertModelAllowed(model, { config: this.guard.config, allowBlocked: this.guard.allowModels || [] });
    return providerRoute(this._catalog(), model);
  }

  /** @private */
  _resolveTtsModel(voiceOptions = {}, meta = {}) {
    return resolveModelId(meta.model, resolveModelId(voiceOptions.model, this.defaultModels.tts));
  }

  /** @private */
  _resolveMediaModel(options = {}, meta = {}) {
    return resolveModelId(meta.model, resolveModelId(options.model, this.defaultModels.image));
  }

  /**
   * Finds the registry entry for a script voice: by registry key (the name) or by any entry's
   * `voice_id` value (exact, case-sensitive). Returns null when there is none.
   * @private
   */
  _findVoiceEntry(name) {
    const voices = this.guard.config.voices || {};
    if (Object.hasOwn(voices, name)) return voices[name];
    return Object.values(voices).find((e) => e && e.voice_id && e.voice_id === name) || null;
  }

  /** @private */
  _isSystemVoice(name) {
    return isSystemVoice(name, this.guard.config.systemVoices || []);
  }

  /** Adds the registered voice id so it is part of the cache key (see lib/tts-options.mjs). @private */
  _withResolvedVoice(voiceOptions) {
    return resolveRegisteredVoice(voiceOptions, this.guard.config);
  }

  /**
   * Billable path: the voice id to send. A named voice must be registered (by name or voice_id),
   * or be a provider-native system voice; a pending clone always fails.
   * @private
   */
  _voiceIdToSend(voiceOptions) {
    if (voiceOptions.voiceId || voiceOptions.voice_id) return voiceOptions.voiceId || voiceOptions.voice_id;
    const name = voiceOptions.voice;
    if (typeof name !== 'string' || name === '' || name === 'default') return 'Friendly_Person';
    const entry = this._findVoiceEntry(name);
    if (entry && entry.pending) {
      throw new Error('Voice "' + name + '" is pending (an unfinished clone). Re-run voice-clone with --force or remove the entry.');
    }
    if (this._isSystemVoice(name)) return name;
    throw new Error(
      'Voice "' + name + '" is not registered in video-guard.json voices (by name or voice_id) and is not a system voice. ' +
        'Run voice-clone.mjs, add it to systemVoices, or use "default".',
    );
  }

  /**
   * Submits a provider job along its `route` (or, with `resumeTaskId`, only polls an existing one) and polls it
   * to completion. EVERYTHING after the submit rethrows as a BillingFailureError that carries the
   * task id, so a billed task is never lost:
   *   - `timedOut`: the window ended (resumable);
   *   - `retryable`: transient/recoverable (download, journal, post-process) and resumable;
   *   - neither: the provider reported a terminal failure (failed/canceled): nothing to resume.
   * A submit that throws after the request may have reached the server is "may have been billed";
   * a 4xx before any task id is a `preTask` rejection (nothing was billed).
   * Polling is bounded either by `maxPolls` or, for long jobs, by `windowMs` with a growing delay
   * (`backoff`); transient poll exceptions are tolerated until the window ends.
   * @private
   */
  async _runProviderJob({ route, body, maxPolls, intervalMs, what, windowMs, backoff, resumeTaskId, onSubmitting, onSubmitted, track = {} }) {
    const model = route.apiId;
    const key = this.env[route.envKey];
    const authorization = route.authorization(key);
    const snippet = async (res) => {
      try {
        return typeof res.text === 'function' ? ' Response: ' + String(await res.text()).slice(0, 300) : '';
      } catch {
        return '';
      }
    };
    let taskId = resumeTaskId ? String(resumeTaskId) : undefined;
    if (taskId) track.taskId = taskId;
    if (!taskId) {
      if (onSubmitting) {
        try {
          await onSubmitting();
        } catch (e) {
          const err = new Error('Could not journal the submit intent (' + e.message + '); nothing was sent.');
          err.notSubmitted = true;
          throw err;
        }
      }
      let res;
      try {
        res = await this._fetch(route.submitUrl(model), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: authorization },
          body: JSON.stringify(route.wrap(model, body)),
        });
      } catch (e) {
        throw new BillingFailureError(
          what + ' request to ' + model + ' failed before a response (' + e.message + '); the request may have reached the provider and MAY HAVE BEEN BILLED.',
          { retryable: true, mayHaveBeenBilled: true },
        );
      }
      if (!res.ok) {
        const preTask = res.status >= 400 && res.status < 500;
        throw new BillingFailureError(
          what + ' request to ' + model + ' failed (HTTP ' + res.status + ').' + (await snippet(res)) + (preTask ? '' : ' It MAY HAVE BEEN BILLED.'),
          { preTask, mayHaveBeenBilled: !preTask, retryable: !preTask },
        );
      }
      let data;
      try {
        data = await res.json();
      } catch (e) {
        throw new BillingFailureError(what + ' response could not be read (' + e.message + '); the job MAY HAVE BEEN BILLED.', { mayHaveBeenBilled: true, retryable: true });
      }
      const rawId = taskIdOf(data);
      if (!rawId) {
        throw new BillingFailureError(what + ' request to ' + model + ' returned no task id; it MAY HAVE BEEN BILLED. Check the provider dashboard.', { mayHaveBeenBilled: true, retryable: true });
      }
      taskId = String(rawId);
      track.taskId = taskId;
      try {
        // Persist the id BEFORE polling so a timeout or crash can never lose a billed task.
        if (onSubmitted) await onSubmitted(taskId);
      } catch (e) {
        throw new BillingFailureError(what + ' task ' + taskId + ' was submitted (billed) but could not be journaled: ' + e.message, { taskId, retryable: true });
      }
    }
    const startedAt = this._now();
    let delay = intervalMs;
    for (let i = 0; windowMs !== undefined ? this._now() - startedAt < windowMs : i < maxPolls; i++) {
      await this._sleep(delay);
      if (backoff) delay = Math.min(Math.round(delay * backoff.factor), backoff.maxMs);
      let pollData;
      try {
        const pollRes = await this._fetch(route.pollUrl(taskId), {
          headers: { Authorization: authorization },
        });
        if (!pollRes.ok) continue;
        pollData = await pollRes.json();
      } catch {
        continue; // transient network/parse error: keep polling until the window ends
      }
      const status = statusOf(pollData);
      const state = jobStateOf(pollData);
      if (state === 'done') {
        const url = outputUrlOf(pollData);
        if (!url) throw new BillingFailureError(what + ' task ' + taskId + ' completed without an output.', { taskId, retryable: true });
        try {
          const dl = await this._fetch(url);
          if (!dl.ok) throw new Error('HTTP ' + dl.status);
          const buf = Buffer.from(await dl.arrayBuffer());
          if (buf.length === 0) throw new Error('empty file');
          return buf;
        } catch (e) {
          throw new BillingFailureError(what + ' task ' + taskId + ' output download failed (' + e.message + '); resume to download it again.', { taskId, retryable: true });
        }
      }
      if (state === 'failed') {
        const why = pollData.data?.error || pollData.error;
        throw new BillingFailureError(what + ' task ' + taskId + ' ended with status "' + status + '".' + (why ? ' ' + String(why).slice(0, 300) : ''), { taskId });
      }
    }
    throw new BillingFailureError(
      'Timed out waiting for ' + what + ' task ' + taskId + ' (' + model + '); it may still be running or billed. Check the provider dashboard before retrying.',
      { taskId, timedOut: true, retryable: true },
    );
  }

  /**
   * Runs one authorized provider call, settling the ledger as ok or failed.
   * @private
   */
  async _billed(ticket, run) {
    try {
      const out = await run();
      ticket.settle('ok');
      return out;
    } catch (err) {
      ticket.settle('failed', err.message);
      throw err;
    }
  }

  /**
   * Synthesizes text-to-speech audio with deterministic caching.
   * @param {string} text
   * @param {Record<string, unknown>} [voiceOptions={}]
   * @param {{ ref?: string, model?: string }} [meta={}] Ledger label and request-model override (not part of the cache key).
   * @returns {Promise<AssetSynthesisResult>}
   */
  async synthesizeTTS(text, voiceOptions = {}, meta = {}) {
    const cleanText = (text || '').trim();
    if (!cleanText) {
      throw new Error('TTS synthesis requires non-empty text');
    }
    const options = this._withResolvedVoice(voiceOptions);
    const sha256 = this.cacheManager.computeHash(cleanText, options);
    // A keyless run keeps its silence under `<key>-offline`, mirroring avatars: the
    // real key can never be poisoned, and an offline re-run is still a cache hit.
    const model = this._resolveTtsModel(options, meta);
    const credential = this._credentialFor(model);
    const billable = Boolean(credential.value);
    const cacheKey = billable ? sha256 : sha256 + '-offline';
    const cachedPath = await this.cacheManager.get(cacheKey, 'mp3', 'tts');

    if (cachedPath) {
      this.guard.recordCacheHit({ kind: 'tts', ref: meta.ref });
      const stats = fs.statSync(cachedPath);
      const durationSeconds = await probeAudioDuration(cachedPath, this.probeDeps);
      return { assetPath: cachedPath, sha256, fromCache: true, durationSeconds, fileSizeBytes: stats.size };
    }
    if (!billable) {
      if (this.guard.dryRun) return this._skipped(sha256);
      // A complete catalog whose key is merely unset gets the offline placeholder below. A
      // catalog that cannot NAME a credential is a different failure and is refused: silence
      // there looks delivered, and the run only dies later at caption alignment.
      assertCredentialResolvable(this._catalog(), model);
      console.warn(`[asset-synthesizer] WARNING: ${this._missingCredentialLabel(credential)} for ${model}. Generating silent synthetic audio placeholder for TTS (offline/test mode: zero voice content).`);
      // Stored under its own key, so a later keyed run never gets a hit on silence.
      // The logical hash stays the real one: callers key other artifacts by it.
      const stored = await this._storeTts(cacheKey, this._generateSyntheticAudio(cleanText, options));
      return { ...stored, sha256 };
    }

    return this._singleFlight('tts:' + sha256, async () => {
      if (this._alreadyPlanned('tts:' + sha256)) return this._skipped(sha256);
      const voiceId = this._voiceIdToSend(options);
      const route = this._routeFor(model);
      const ticket = await this.guard.authorize({
        kind: 'tts',
        model,
        estUsd: estimateCallUsd('tts', model, { chars: cleanText.length }),
        ref: meta.ref,
      });
      if (!ticket) return this._skipped(sha256);
      const audioBuffer = await this._billed(ticket, () =>
        this._runProviderJob({
          route,
          what: 'TTS',
          maxPolls: 20,
          intervalMs: 1500,
          body: {
            text: cleanText,
            voice_id: voiceId,
            speed: options.speed || 1.0,
            language: mapTtsLanguage(options.language),
            emotion: options.emotion || 'neutral',
          },
        }),
      );
      return this._storeTts(sha256, audioBuffer);
    });
  }

  /** @private */
  async _storeTts(sha256, audioBuffer) {
    const assetPath = await this.cacheManager.put(sha256, 'mp3', audioBuffer, 'tts');
    const stats = fs.statSync(assetPath);
    const durationSeconds = await probeAudioDuration(assetPath, this.probeDeps);
    return { assetPath, sha256, fromCache: false, durationSeconds, fileSizeBytes: stats.size };
  }

  /**
   * Resolves or synthesizes talking avatar video with lip-sync animation.
   * @param {string} imagePath Base character portrait
   * @param {string} audioPath Voice narration track
   * @param {Record<string, unknown>} [avatarOptions={}]
   * @param {{ ref?: string }} [meta={}] Ledger label (not part of the cache key).
   * @returns {Promise<AssetSynthesisResult>}
   */
  resolveTalkingAvatar(imagePath, audioPath, avatarOptions = {}, meta = {}) {
    // Avatar jobs are the expensive ones: bounded in-process AND across processes (slot lock files),
    // and the cache is re-checked INSIDE the slot so duplicate requests never double-bill.
    return this.guard.avatarLimit(() => this._resolveTalkingAvatar(imagePath, audioPath, avatarOptions, meta));
  }

  /**
   * @param {{ ref?: string, cacheKey?: string, durationSeconds?: number, resumeTaskId?: string, windowMs?: number,
   *   intervalMs?: number, backoff?: { factor: number, maxMs: number }, warn?: (m: string) => void,
   *   pending?: { onSubmitting?: Function, onSubmitted?: Function, onResult?: Function } }} meta
   *   A `cacheKey` marks a managed job (synthesize-avatar): it is never replaced by an offline placeholder.
   * @private
   */
  async _resolveTalkingAvatar(imagePath, audioPath, avatarOptions = {}, meta = {}) {
    const sha256 = meta.cacheKey || this.cacheManager.computeHash(`${imagePath}:${audioPath}`, avatarOptions);
    const cachedPath = await this.cacheManager.get(sha256, 'mp4', 'temp');
    if (cachedPath) {
      this.guard.recordCacheHit({ kind: 'avatar', ref: meta.ref });
      return { assetPath: cachedPath, sha256, fromCache: true, fileSizeBytes: fs.statSync(cachedPath).size };
    }

    const model = resolveModelId(avatarOptions.model, this.defaultModels.avatar);
    const credential = this._credentialFor(model);
    if (!credential.value) {
      if (meta.cacheKey) {
        throw new Error((credential.envKey ? credential.envKey + ' is not set' : 'No provider credential is set') + ': refusing to produce a placeholder avatar.');
      }
      if (this.guard.dryRun) return this._skipped(sha256);
      // Offline placeholder: stored under its own key so it can never be served once a real key exists.
      const stub = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
      const assetPath = await this.cacheManager.put(sha256 + '-offline', 'mp4', stub, 'temp');
      return { assetPath, sha256, fromCache: false, fileSizeBytes: stub.length };
    }

    if (this._alreadyPlanned('avatar:' + sha256)) return this._skipped(sha256);
    const resumeId = meta.resumeTaskId;
    const resolution = avatarOptions.resolution || defaultResolutionFor(this._declaredModel(model));
    let ticket = null;
    let estUsd = 0;
    let request = null;
    // A resumed task was authorized when it was submitted: it is only polled, never re-checked.
    let route = resumeId ? this._routeFor(model, { checkGuard: false }) : null;
    if (!resumeId) {
      // Everything that can be checked is checked BEFORE any spend: inputs (fail closed), duration, cap.
      request = buildAvatarRequest({ imagePath, audioPath, resolution, requestMap: this._declaredModel(model)?.request_map });
      const seconds =
        Number(meta.durationSeconds) || Number(avatarOptions.durationSeconds) || (await probeAudioDuration(audioPath, this.probeDeps)) || 0;
      if (!(seconds > 0)) {
        throw new Error('Cannot price the avatar job: the audio duration is unknown (refusing to bill on a guess).');
      }
      const maxSeconds = this.guard.config.maxAvatarSeconds;
      if (seconds > maxSeconds) {
        throw new Error('The avatar audio is ' + seconds + 's, over maxAvatarSeconds (' + maxSeconds + 's) in video-guard.json: refusing to bill it.');
      }
      estUsd = estimateCallUsd('avatar', model, { seconds });
      route = this._routeFor(model);
      ticket = await this.guard.authorize({ kind: 'avatar', model, estUsd, ref: meta.ref });
      if (!ticket) return this._skipped(sha256);
    }
    const settle = (outcome, detail, extra) =>
      ticket ? ticket.settle(outcome, detail, extra) : this.guard.noteOutcome({ kind: 'avatar', model, ref: meta.ref }, outcome, detail);
    const fail = (err) => {
      settle('failed', err.message, err.preTask || err.notSubmitted ? { refundUsd: estUsd } : undefined);
      meta.pending?.onResult?.(journalStatus(err), err.message);
    };

    const track = {};
    let assetPath;
    let raw;
    try {
      raw = await this._runProviderJob({
        route,
        what: 'Avatar',
        maxPolls: 30,
        intervalMs: meta.intervalMs ?? 2000,
        windowMs: meta.windowMs,
        backoff: meta.backoff,
        resumeTaskId: resumeId,
        onSubmitting: meta.pending?.onSubmitting ? () => meta.pending.onSubmitting({ model, estUsd }) : undefined,
        onSubmitted: meta.pending?.onSubmitted,
        track,
        body: request,
      });
      if (!(raw.length >= 12 && raw.subarray(4, 8).toString('latin1') === 'ftyp')) {
        const peek = raw.subarray(0, 120).toString('utf8').replace(/[^\x20-\x7e]+/g, ' ').trim();
        throw new BillingFailureError('Avatar task ' + track.taskId + ' returned something that is not an MP4 (no ftyp box; starts with: ' + peek + '). Nothing was cached; resume to download it again.', { taskId: track.taskId, retryable: true });
      }
      // The raw clip is cached FIRST (tmp+rename).
      assetPath = await this.cacheManager.put(sha256, 'mp4', raw, 'temp');
    } catch (err) {
      const wrapped =
        err instanceof BillingFailureError || err.notSubmitted
          ? err
          : new BillingFailureError('Avatar job failed after submit: ' + err.message, { taskId: track.taskId, retryable: Boolean(track.taskId), mayHaveBeenBilled: !track.taskId });
      fail(wrapped);
      throw wrapped;
    }
    // The provider does not enforce `resolution`: read the clip's real pixels back so
    // the audit trail and the operator see what was actually produced (#691).
    const size = await probeVideoSize(assetPath, this.probeDeps);
    const clip = checkAvatarClip({ resolution, width: size?.width, height: size?.height });
    if (clip.warning) meta.warn?.(clip.warning);
    const sizeNote = clip.width ? `clip ${clip.width}x${clip.height}, declared ${resolution}` : `clip size unreadable, declared ${resolution}`;
    settle('ok', sizeNote, estUsd > 0 ? { chargedUsd: estUsd } : {}); // only after the clip is safely in the cache
    meta.pending?.onResult?.('completed');
    return {
      assetPath,
      sha256,
      fromCache: false,
      fileSizeBytes: fs.statSync(assetPath).size,
      ...(clip.width ? { width: clip.width, height: clip.height } : {}),
      declaredResolution: resolution,
    };
  }

  /**
   * Resolves or synthesizes a visual image media asset from a prompt.
   * @param {string} prompt
   * @param {Record<string, unknown>} [options={}]
   * @param {{ ref?: string, model?: string }} [meta={}] Ledger label and request-model override (not part of the cache key).
   * @returns {Promise<AssetSynthesisResult>}
   */
  async resolveMedia(prompt, options = {}, meta = {}) {
    const cleanPrompt = (prompt || '').trim();
    const sha256 = this.cacheManager.computeHash(cleanPrompt, options);
    const imageModel = this._resolveMediaModel(options, meta);
    const billable = Boolean(this._credentialFor(imageModel).value);
    if (billable && !imageModel) {
      // The blueprint pins no vendor model: the domain plugs one in (refused before any spend or plan line).
      throw new Error(
        'No image_model resolved for this prompted layer. The blueprint pins no vendor model: declare `image_model:: <api_id>` ' +
          '(a merged-catalog image Model) in the domain video-defaults_coNNtent_NN.md, or on the Series, Preset, Video or Scene. Nothing was spent.',
      );
    }
    const cacheKey = billable ? sha256 : sha256 + '-offline';
    const cachedPath = await this.cacheManager.get(cacheKey, 'png', 'images');
    if (cachedPath) {
      this.guard.recordCacheHit({ kind: 'image', ref: meta.ref });
      return { assetPath: cachedPath, sha256, fromCache: true, fileSizeBytes: fs.statSync(cachedPath).size };
    }
    if (!billable && this.guard.dryRun) return this._skipped(sha256);

    return this._singleFlight('img:' + sha256, async () => {
      if (billable && this._alreadyPlanned('img:' + sha256)) return this._skipped(sha256);
      const imageBuffer = await this._generateMediaFromPrompt(cleanPrompt, options, meta);
      if (imageBuffer === null) return this._skipped(sha256);
      // A keyless run stores its local placeholder under its own key, so the real
      // image key can never be poisoned by a placeholder (design D10).
      const assetPath = await this.cacheManager.put(cacheKey, 'png', imageBuffer, 'images');
      return { assetPath, sha256, fromCache: false, fileSizeBytes: fs.statSync(assetPath).size };
    });
  }

  /**
   * Generates a standard synthetic MP3 buffer with ID3 header for offline test environments.
   * @private
   */
  _generateSyntheticAudio(text, voiceOptions) {
    // Estimate word count to produce corresponding sized buffer (1 sec ~ 16KB at 128kbps)
    const words = text.trim().split(/\s+/).length;
    const duration = Math.max(1, Math.round((words / 2.5) * 10) / 10);
    const byteLength = Math.max(1024, Math.round(duration * 16000));
    const buf = Buffer.alloc(byteLength);

    // Write minimal MP3 frame header pattern (0xFFFB = MPEG-1 Layer 3 128kbps 44.1kHz)
    for (let i = 0; i < byteLength - 4; i += 418) {
      buf[i] = 0xff;
      buf[i + 1] = 0xfb;
      buf[i + 2] = 0x90;
      buf[i + 3] = 0x64;
    }
    return buf;
  }


  /**
   * Generates a visual asset at the resolved `options.size` (spec S4, derived from the
   * primary format unless set): a billable image from the resolved model's own Provider when
   * that Provider's credential is set (one provider only, never a second one), or a free
   * local placeholder otherwise, drawn at that size or else at `meta.canvas` (the primary
   * canvas). Returns null in dry-run.
   * @private
   */
  async _generateMediaFromPrompt(prompt, options = {}, meta = {}) {
    const size = parseImageSize(options.size);
    const model = this._resolveMediaModel(options, meta);
    if (this._credentialFor(model).value) {
      const route = this._routeFor(model);
      const ticket = await this.guard.authorize({
        kind: 'image',
        model,
        estUsd: estimateCallUsd('image', model),
        ref: meta.ref,
      });
      if (!ticket) return null;
      return this._billed(ticket, () =>
        this._runProviderJob({
          route,
          what: 'Image',
          maxPolls: 30,
          intervalMs: 2000,
          // Without a resolved size the provider default applies.
          body: imageRequestBody(prompt, size, route.sizeFormat),
        }),
      );
    }

    // 3. High-quality artistic visual scene composition
    const escapeXml = (str) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const provider = escapeXml(options.provider || 'Offline');
    const modelLabel = escapeXml(options.model || 'placeholder');
    const title = escapeXml(options.title || options.layer_name || 'SCENE LAYER');
    const cleanPrompt = escapeXml(prompt);
    const accent = options.accentColor || '#e11d48';

    // Thematic background palette based on prompt
    const is60s = /196[0-9]|beatles|rebel/i.test(prompt);
    const is70s = /197[0-9]|sticky|exile/i.test(prompt);
    const is80s = /198[0-9]|199[0-9]|estadios|stadium|abbey/i.test(prompt);

    const gradStart = is60s ? '#0f172a' : is70s ? '#2e1065' : is80s ? '#1e1b4b' : '#18181b';
    const gradMid = is60s ? '#1e293b' : is70s ? '#4c1d95' : is80s ? '#312e81' : '#09090b';
    const gradEnd = is60s ? '#090d16' : is70s ? '#1e1b4b' : is80s ? '#0f172a' : '#18181b';
    const themeHighlight = is60s ? '#38bdf8' : is70s ? '#ec4899' : is80s ? '#f59e0b' : accent;

    // The placeholder follows the resolved size, else the primary canvas (spec S4); the
    // 1920x1080 artwork is centered in it, and the background fills the whole canvas.
    const canvas = offlineCanvas(size, meta.canvas);
    const svg = `
    <svg width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${gradStart}"/>
          <stop offset="50%" stop-color="${gradMid}"/>
          <stop offset="100%" stop-color="${gradEnd}"/>
        </linearGradient>
        <radialGradient id="stageGlow" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stop-color="${themeHighlight}" stop-opacity="0.35"/>
          <stop offset="60%" stop-color="${gradMid}" stop-opacity="0.1"/>
          <stop offset="100%" stop-color="${gradEnd}" stop-opacity="0"/>
        </radialGradient>
        <filter id="cardShadow">
          <feDropShadow dx="0" dy="12" stdDeviation="20" flood-color="#000" flood-opacity="0.8"/>
        </filter>
        <pattern id="filmGrain" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="2" height="2" fill="#ffffff" fill-opacity="0.04"/>
          <rect x="2" y="2" width="2" height="2" fill="#000000" fill-opacity="0.05"/>
        </pattern>
      </defs>
      <rect width="${canvas.width}" height="${canvas.height}" fill="url(#bg)"/>
      <rect width="${canvas.width}" height="${canvas.height}" fill="url(#stageGlow)"/>
      <rect width="${canvas.width}" height="${canvas.height}" fill="url(#filmGrain)"/>
      <svg x="0" y="0" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid meet">

      <!-- Ambient Stage Lights -->
      <circle cx="300" cy="180" r="400" fill="${themeHighlight}" fill-opacity="0.12"/>
      <circle cx="1620" cy="220" r="450" fill="${themeHighlight}" fill-opacity="0.10"/>
      <circle cx="960" cy="540" r="520" fill="none" stroke="${themeHighlight}" stroke-width="2" stroke-opacity="0.25"/>
      <circle cx="960" cy="540" r="420" fill="none" stroke="${themeHighlight}" stroke-width="1.5" stroke-dasharray="16,16" stroke-opacity="0.35"/>

      <!-- Top Badge -->
      <rect x="80" y="70" width="380" height="54" rx="27" fill="${themeHighlight}" fill-opacity="0.2" stroke="${themeHighlight}" stroke-width="2"/>
      <text x="270" y="105" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="bold" fill="${themeHighlight}" text-anchor="middle" letter-spacing="2">${provider.toUpperCase()} AI ENGINE</text>
      <text x="1840" y="108" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="bold" fill="#94a3b8" text-anchor="end">${modelLabel}</text>

      <!-- Main Visual Subject Card -->
      <g filter="url(#cardShadow)">
        <rect x="180" y="260" width="1560" height="520" rx="28" fill="#030712" fill-opacity="0.88" stroke="${themeHighlight}" stroke-width="2" stroke-opacity="0.6"/>
        
        <!-- Era & Title Header -->
        <text x="960" y="370" font-family="Arial, Helvetica, sans-serif" font-size="52" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1.5">${title.toUpperCase()}</text>
        
        <rect x="820" y="405" width="280" height="6" rx="3" fill="${themeHighlight}"/>

        <!-- Prompt Text -->
        <text x="960" y="475" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="400" fill="#cbd5e1" text-anchor="middle">
          VISUAL BIT PROMPT:
        </text>
        <text x="960" y="525" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="600" fill="#f8fafc" text-anchor="middle">
          &quot;${cleanPrompt.slice(0, 110)}${cleanPrompt.length > 110 ? '...' : ''}&quot;
        </text>

        <!-- Generation Details -->
        <rect x="360" y="590" width="1200" height="130" rx="16" fill="#0f172a" fill-opacity="0.75" stroke="#334155" stroke-width="1.5"/>
        <text x="960" y="635" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="bold" fill="${themeHighlight}" text-anchor="middle" letter-spacing="1">
          ✦ SYNTHESIZED SCENE LAYER • 1920x1080 HD BITMAP • CONTENT-DERIVED CACHE ✦
        </text>
        <text x="960" y="680" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="400" fill="#94a3b8" text-anchor="middle">
          Layer Asset Source: layers/ • Optimized for HyperFrames Compositing &amp; FFmpeg H.264
        </text>
      </g>

      <!-- Bottom Watermark -->
      <text x="960" y="1000" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="500" fill="#64748b" text-anchor="middle">
        cogNNitive Video • WaveSpeed &amp; HyperFrames Unified Pipeline
      </text>
      </svg>
    </svg>`;

    if (sharp) {
      try {
        return await sharp(Buffer.from(svg.trim())).png().toBuffer();
      } catch (e) {
        console.error('SVG Sharp Error:', e);
      }
    }
    return this._generatePlaceholderImage(canvas);
  }

  /**
   * A solid placeholder PNG at `canvas` (the resolved size or the primary canvas), used
   * when `sharp` cannot rasterize the offline composition. Its header carries the real
   * size, so `fit` classifies it like the provider image it stands in for.
   * @private
   */
  _generatePlaceholderImage(canvas = OFFLINE_DEFAULT_CANVAS) {
    return solidPng(canvas.width, canvas.height, [24, 24, 27]);
  }
}

/** The canvas of an offline placeholder when neither a size nor a primary canvas is known. */
const OFFLINE_DEFAULT_CANVAS = Object.freeze({ width: 1920, height: 1080 });

/** The offline placeholder canvas: the resolved size, else the primary canvas, else 1920x1080. */
function offlineCanvas(size, canvas) {
  if (size) return size;
  if (canvas && Number(canvas.width) > 0 && Number(canvas.height) > 0) return { width: Number(canvas.width), height: Number(canvas.height) };
  return OFFLINE_DEFAULT_CANVAS;
}

/**
 * The image request body for a Provider's `size_format`: `star` sends `size: "W*H"`,
 * `aspect_ratio` sends the nearest supported `aspect_ratio`. Without a size, the prompt only.
 */
export function imageRequestBody(prompt, size, sizeFormat = 'star') {
  if (!size) return { prompt };
  if (sizeFormat === 'aspect_ratio') return { prompt, aspect_ratio: replicateAspectRatio(size) };
  return { prompt, size: size.width + '*' + size.height };
}

/**
 * The `aspect_ratio` values the Replicate flux-schnell input accepts. Taken from the
 * provider's published model schema; only `16:9` is exercised by a real request in this
 * repository, the rest are not verified against the live API.
 */
const REPLICATE_ASPECT_RATIOS = ['1:1', '16:9', '21:9', '3:2', '2:3', '4:5', '5:4', '3:4', '4:3', '9:16', '9:21'];

/** The Replicate `aspect_ratio` nearest to a resolved size (smallest log-ratio distance). */
export function replicateAspectRatio(size) {
  const goal = Math.log(size.width / size.height);
  let best = REPLICATE_ASPECT_RATIOS[0];
  let bestD = Infinity;
  for (const label of REPLICATE_ASPECT_RATIOS) {
    const [w, h] = label.split(':').map(Number);
    const d = Math.abs(Math.log(w / h) - goal);
    if (d < bestD - 1e-12) {
      best = label;
      bestD = d;
    }
  }
  return best;
}

/** A valid RGB PNG of one solid color (no external dependency). */
function solidPng(width, height, [r, g, b]) {
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y++) row.copy(raw, y * row.length);
  const crcTable = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  const crc = (buf) => {
    let c = -1;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
