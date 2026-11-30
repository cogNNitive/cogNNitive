/**
 * nn-conntent/test/animatic.test.mjs
 *
 * The preview animatic profile and its render seam (tasks 3b-2.6/3b-2.7).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ANIMATIC_FPS,
  ANIMATIC_WIDTH,
  animaticName,
  animaticProfile,
  markPlaceholderAvatars,
  renderAnimatic,
} from '../scripts/lib/animatic.mjs';

test('the animatic is 640 px wide, 15 fps, at the primary format aspect', () => {
  assert.equal(ANIMATIC_WIDTH, 640);
  assert.equal(ANIMATIC_FPS, 15);
  assert.deepEqual(animaticProfile({ primaryWidth: 1920, primaryHeight: 1080 }), {
    width: 640,
    height: 360,
    fps: 15,
  });
  assert.deepEqual(animaticProfile({ primaryWidth: 1080, primaryHeight: 1920 }), {
    width: 640,
    height: 1138,
    fps: 15,
  });
});

test('the animatic name carries the slug and the low-res dimensions', () => {
  assert.equal(animaticName({ slug: 'probe', width: 640, height: 360 }), 'probe_animatic_640x360.mp4');
});

// Issue #1134: a still avatar is a placeholder, and an animatic must SAY so on the frame.
test('the animatic marks a still avatar layer as a placeholder (issue #1134)', () => {
  // The EMITTED shape: fields flat on the Layer, layers under `scene.props.layers`.
  const manifest = {
    width: 640,
    height: 360,
    tracks: {
      scenes: [
        {
          id: 'scene_a',
          props: {
            layers: [
              { layer_z_index: 1, layer_type: 'avatar', layer_asset_source: 'pose.png' },
              {
                layer_z_index: 2,
                layer_type: 'video',
                layer_avatar_origin: true,
                layer_asset_source: 'clip.mp4',
              },
            ],
          },
        },
      ],
    },
  };
  const out = markPlaceholderAvatars(manifest);
  const layers = out.tracks.scenes[0].props.layers;
  const still = layers.find((l) => l.layer_asset_source === 'pose.png');
  assert.equal(still.layer_placeholder, true, 'the still is flagged');
  assert.match(still.layer_placeholder_label, /placeholder/i);
  const real = layers.find((l) => l.layer_asset_source === 'clip.mp4');
  assert.equal(real.layer_placeholder, undefined, 'a real lip-sync clip is not a placeholder');
});

test('marking placeholders never mutates the manifest it was given', () => {
  const manifest = {
    width: 640,
    height: 360,
    tracks: {
      scenes: [
        { id: 's', props: { layers: [{ layer_type: 'avatar', layer_asset_source: 'pose.png' }] } },
      ],
    },
  };
  const out = markPlaceholderAvatars(manifest);
  assert.notEqual(out.tracks.scenes[0].props.layers[0], manifest.tracks.scenes[0].props.layers[0]);
  assert.equal(manifest.tracks.scenes[0].props.layers[0].layer_placeholder, undefined);
});

test('the placeholder label reaches the emitted composition HTML (issue #1134)', async () => {
  const { buildProject } = await import('../scripts/scene-project.mjs');
  const manifest = {
    width: 640,
    height: 360,
    fps: 15,
    tracks: {
      scenes: [
        {
          id: 's',
          durationInFrames: 150,
          props: { layers: [{ layer_z_index: 1, layer_type: 'avatar', layer_asset_source: 'pose.png' }] },
        },
      ],
      overlays: [],
    },
    metadata: {},
  };
  const html = buildProject(markPlaceholderAvatars(manifest), {}).compositions[0].html;
  assert.match(html, /nn-placeholder-label/, 'the frame says the portrait is a still');
  assert.match(html, /Avatar placeholder/);
});

test('renderAnimatic renders the low-res profile as an animatic', async () => {
  const captured = [];
  await renderAnimatic({
    scriptPath: 'series/s/episodes/e/e_coNNtent_NN.md',
    primaryWidth: 1920,
    primaryHeight: 1080,
    render: async (options) => {
      captured.push(options);
      return { outputVideoPath: 'x' };
    },
  });
  assert.deepEqual(captured[0], {
    scriptPath: 'series/s/episodes/e/e_coNNtent_NN.md',
    width: 640,
    height: 360,
    fps: 15,
    kind: 'animatic',
    markPlaceholders: markPlaceholderAvatars,
  });
});
