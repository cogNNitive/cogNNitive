/**
 * nn-conntent/scripts/lib/animatic.mjs
 *
 * The preview animatic: a low-resolution cut with the real audio and the character pose
 * still (or the generated image), rendered before the preview gate so the reviewer sees
 * and hears the episode (capability conntent-produce-command "The animatic"; design
 * D-P4; task 3b-2.6/3b-2.7).
 *
 * Zero external dependencies. ESM module.
 */

import { renderVideo } from './render.mjs';
import { isAvatarLayer } from './avatar-jobs.mjs';

/** The animatic is always 640 px wide (named constant, testable). */
export const ANIMATIC_WIDTH = 640;

/** The animatic frame rate (named constant, testable). */
export const ANIMATIC_FPS = 15;

/** What the still portrait is labelled with on the animatic frame (issue #1134). */
export const PLACEHOLDER_LABEL = 'Avatar placeholder — real lip-sync not rendered in the animatic';

/**
 * The animatic renders the character pose as a STILL (animatic.mjs:4-5), and until now that
 * fact lived only in comments: nothing on the frame said the portrait does not move. This
 * copies the manifest and flags every avatar Layer that has no lip-sync clip, so `buildProject`
 * can draw the label (issue #1134).
 *
 * Two shapes exist and both are handled: a compile-time manifest keeps a Layer's fields under
 * `properties`; an emitted project has them hoisted flat onto the Layer and hangs the layers on
 * `scene.props.layers`. A Layer carrying a clip is marked `layer_avatar_origin` by
 * `applyCachedAvatars` and is NOT a placeholder.
 *
 * The avatar predicate is the ONE exported by `avatar-jobs.mjs`, reused rather than
 * re-declared, so the label and the render refusal can never disagree about which Layer is the
 * avatar.
 *
 * Pure: the manifest handed in is never mutated.
 * @param {object} manifest
 * @returns {object} a shallow copy with copied scenes and layers
 */
export function markPlaceholderAvatars(manifest) {
  if (!manifest?.tracks?.scenes) return manifest;

  const markLayer = (layer) => {
    if (!layer) return layer;
    const nested = layer.properties;
    // Compile-time shape: the Layer keeps its fields under `properties`, where the one
    // avatar predicate reads them.
    if (nested) {
      if (!isAvatarLayer(layer) || nested.layer_avatar_origin) return layer;
      const marker = { layer_placeholder: true, layer_placeholder_label: PLACEHOLDER_LABEL };
      return { ...layer, properties: { ...nested, ...marker } };
    }
    // Emitted shape: fields are flat. A Layer is a rendered clip only when
    // `applyCachedAvatars` stamped `layer_avatar_origin`; a flat avatar Layer without that
    // stamp is the still pose this label exists for.
    const isFlatAvatar =
      String(layer.layer_type || '').toLowerCase().trim() === 'avatar' || Boolean(layer.layer_avatar);
    if (!isFlatAvatar || layer.layer_avatar_origin) return layer;
    return {
      ...layer,
      layer_placeholder: true,
      layer_placeholder_label: PLACEHOLDER_LABEL,
    };
  };

  const mapLayers = (layers) => (Array.isArray(layers) ? layers.map(markLayer) : layers);

  const scenes = manifest.tracks.scenes.map((scene) => {
    if (Array.isArray(scene?.props?.layers)) {
      return { ...scene, props: { ...scene.props, layers: mapLayers(scene.props.layers) } };
    }
    if (Array.isArray(scene?.layers)) {
      return { ...scene, layers: mapLayers(scene.layers) };
    }
    return scene;
  });
  return { ...manifest, tracks: { ...manifest.tracks, scenes } };
}

/**
 * The animatic profile for the primary format (spec S7): 640 px wide, the primary
 * format's aspect, 15 fps.
 * @param {{ primaryWidth: number, primaryHeight: number }} input
 */
export function animaticProfile({ primaryWidth, primaryHeight }) {
  const width = ANIMATIC_WIDTH;
  const height = Math.max(2, Math.round((width * Number(primaryHeight)) / Number(primaryWidth)));
  return { width, height, fps: ANIMATIC_FPS };
}

/** `<slug>_animatic_<W>x<H>.mp4`. */
export function animaticName({ slug, width, height }) {
  return `${slug}_animatic_${width}x${height}.mp4`;
}

/**
 * Renders the one animatic beside the episode, in the primary format's aspect, from its
 * own project `hyperframes/animatic/`. The output name and the low-res profile are owned
 * here; the render primitive does the work.
 *
 * The still character pose is labelled as a placeholder on the frame (issue #1134): the
 * animatic's job is to be reviewed as a preview, so a reviewer must be able to see that the
 * portrait does not move rather than infer it.
 */
export async function renderAnimatic({ scriptPath, primaryWidth, primaryHeight, render = renderVideo, ...options }) {
  const profile = animaticProfile({ primaryWidth, primaryHeight });
  return render({
    scriptPath,
    ...profile,
    kind: 'animatic',
    markPlaceholders: markPlaceholderAvatars,
    ...options,
  });
}
