# Console preview loop

Screenshot the console in Chromium at two widths, compare a later screenshot with that baseline,
and fail when a view moved more than a threshold. It exists for the changes jsdom cannot see:
insets, chart geometry, anything that only exists once the browser lays the page out.

```powershell
# 1. Capture the baseline (outside the repo, or in temp/, which is gitignored).
node scripts/preview/cli.mjs --baseline temp/preview/baseline

# 2. Change something, capture again, compare.
node scripts/preview/cli.mjs --diff temp/preview/baseline
```

Exit code `0` means every view stayed within the threshold, `1` means at least one did not
(or a capture failed), `2` means the run could not start (no Playwright, bad argument, a
directory it refuses to write to).

## What it captures

`scripts/preview/config.json` declares the views. A declaration is `{ id, title, tab, ready }`:

- `id` is the `#nn-view-tabs` token (`domain`, `explorer`, `matrices`, `files`, `procedure`).
- `tab` is the button it clicks after boot; `null` means "the view the artifact lands on".
- `ready` is a selector that must exist after the view is shown. It is the readiness marker, so
  a view the console no longer draws fails loudly instead of becoming an empty screenshot that
  diffs clean forever.

**Only add views that render without user data.** A view that needs a file handle, an edit
session or a saved draft would pin its empty state as the baseline, and every later change to the
real content would be invisible.

## Widths and thresholds

Both widths are always captured: `narrow` (760) and `wide` (1440). The threshold is a percentage
of changed pixels, not a ratio of the area:

```powershell
node scripts/preview/cli.mjs --diff temp/preview/baseline --threshold 0.5
```

A missing baseline image is a failure, never a pass: a new view with no baseline needs one run of
`--baseline` before it can be compared.

## Images never enter the repository

`--baseline`/`--diff` refuse a directory inside the repository except under `temp/`, which is
already gitignored. Use an absolute path outside the checkout when you want to keep a baseline
between runs:

```powershell
node scripts/preview/cli.mjs --diff "$HOME\console-previews\before-typography"
```

Failing views also get a `<view>__<width>__diff.png` next to the images: baseline on the left,
the new capture on the right, every changed pixel magenta. That file is what you open.

## Playwright is optional

The pure half (view resolution, thresholds, report, PNG, image diff) runs with nothing installed.
The capture half needs Playwright and Chromium:

```powershell
npm i -D playwright
npx playwright install chromium
```

The loader tries, in order: `PREVIEW_PLAYWRIGHT` (an exact module path), the project's
`node_modules`, a global `APPDATA\npm\node_modules\playwright`, and the copy `@playwright/mcp`
ships. `--chromium <path>` picks a specific binary when the installed one is not the one the
module expects. `test/preview/preview-capture.test.mjs` skips itself when neither is available, so
CI is not gated on a browser download.

## Why the harness settles the page

Two things in this console make a naive capture non-deterministic, and both were measured
(11.74% and 17.90% of a page differing against *itself*):

- **Animations.** Attention animations (dock blink, ping, glow) keep repainting. The page is
  opened with `reducedMotion: 'reduce'` and a stylesheet that kills animation and transition, so
  every capture shows the same frame.
- **Lazily mounted lists.** The explorer mounts cards in pages behind "Show more". The harness
  clicks it until it is gone, then waits for the node count and document height to stop moving, so
  a capture never lands mid-render.

Captures are served from a loopback HTTP server, not `file://`: the same page from a file URL
rendered two different ways across four captures, while the http origin was byte-identical. That
is also what makes `fixture: "file"` (inline the local CSS) meaningful, since `file://` refuses to
load a sibling stylesheet.

## The acceptance check

The capability is only worth having if it really is deterministic and really notices a change.
Both halves, on any machine:

```powershell
node scripts/preview/cli.mjs --baseline temp/preview/acc
node scripts/preview/cli.mjs --diff     temp/preview/acc          # must be 0% on every view
node scripts/preview/cli.mjs --diff     temp/preview/acc          # and again
```

Then change one inset in a copy and point the run at it:

```powershell
node --input-type=module -e "const fs=require('node:fs');const src=fs.readFileSync('test/fixtures/testlab/domaiNN_console.html','utf8');fs.writeFileSync('temp/padded.html',src.replace('.nn-card {\n  padding: 12px 16px;','.nn-card {\n  padding: 34px 40px;'))"
node scripts/preview/cli.mjs --diff temp/preview/acc --console temp/padded.html
```

The explorer view must fail at both widths, every other view must stay at 0%, and the artifact in
the repository must be untouched. Measured on this fixture: explorer `43.87%` narrow and `53.35%`
wide, the other six views `0%`.

## Files

| File | Role |
|---|---|
| `scripts/preview/cli.mjs` | Argument parsing, the two modes, the exit code. |
| `scripts/preview/views.mjs` | Pure: config validation, capture resolution, report and its text form. |
| `scripts/preview/diff.mjs` | Pure: image comparison, thresholds, the side-by-side image. |
| `scripts/preview/png.mjs` | PNG encode (Node zlib) and decode (no dependencies, all filters). |
| `scripts/preview/capture.mjs` | Playwright: boot, activate a view, settle the page, screenshot. |
| `scripts/preview/report.mjs` | Filesystem: where images go, the guard against writing into the repo. |
| `scripts/preview/config.json` | The declared views. |
| `test/preview/*.test.mjs` | The pure contract, plus the Playwright-gated capture checks. |
