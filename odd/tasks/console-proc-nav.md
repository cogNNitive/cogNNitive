# console-proc-nav

Procedure runner: flow graph readability, right-hand graph column, one renderer, and the
shared dialog shell accessibility. Branch `session/console-proc-nav`. Delivery strategy
`ask-on-risk`. Test runner: `node --test <file>`.

## Specs

- **S1** — The flow graph lives in its own column **on the right**, drawn as SVG by the
  console's one diagram renderer (`nnConsole.renderGraph`); superseded "drawn by ECharts only"
  on 2026-11-28 (see the Log). User: *"Prefiero que él sea un grafo con flechas y nodos … pero que esté en una columna,
  en una tercera columna a la derecha, hecho con ECharts, y mejorando la versión que hay
  ahora"*.
- **S2** — The graph shows the step name **whole**, and colour carries the state.
  User: *"que quepa el nombre del procedimiento completo y con color representando el
  estado"*.
- **S3** — Directed edges with arrowheads; a fork shows its condition on the edge.
- **S4** — The step row opens in place, with instructions, the question and the answer form
  together, right below each other (already true on `main`; must not regress).
- **S5** — Modal shells: the dialog has an accessible name, an icon-only close button has a
  label, Escape fires `onCancel`, and every visible field label is associated with its
  control. The Ku info panel's action bar must be styled.
- **S6** — The native SVG fallback is removed. User: *"Esto lo puedes eliminar"*.

## Tasks

| ID  | Spec | Route | Status | Evidence |
| --- | ---- | ----- | ------ | -------- |
| T1  | S2   | inline | done | `flowGeometry` derives node height from wrapped lines; `cut()` no longer truncates titles |
| T2  | S1   | inline | done | `render()` appends `main` then `rail`; grid `3fr / minmax(300px,2fr)`; rail sticky |
| T3  | S6   | inline | **reverted** | `buildNativeGraph` removed, then restored: it is the only renderer a test (or a page without a chart runtime) can interact with. See the log. |
| T4  | S5   | inline | done | `aria-labelledby` on the three dialogs, close label + `cancel` on `NewElementModal`, `nn-edit-modal-foot` → `nn-edit-modal-actions` |
| T5  | S5   | inline | done | `for`/`id` on concept, model, name, comment, dynamic field labels |
| T6  | S1   | inline | done | Steps tab and its 91-line table panel removed; shared table CSS narrowed to artifacts; dead `.dotmark` rules removed |
| T7  | S4   | inline | done | Tab bar is a `tablist`: `role=tab`/`aria-selected`/`aria-controls`, roving `tabindex`, arrows + Home/End, `:focus-visible`. Rows already used a real `<button>` with `aria-expanded` |
| T8  | S4   | inline | done | "Allowed next" moved out of the collapsed `<details>`; the agent instruction stays folded |

## Log

**L1 (user, verbatim)** — *"Olvida lo de 'con una doble', que debió ser algo que dicté mal
adelante con los cambios, seguimos avanzando haz un plan e implementa los cambios"*.

- Re-verified against `origin/main`, not the primary checkout: the primary was 111 commits
  behind, and the accordion and the reordered columns had already landed there. The audit
  done on the stale tree overstated the gap; the roadmap above is against `origin/main`.
- The graph was already layered top-to-bottom (`pos.y` = layer), so no orientation change was
  needed — only wrapping and height.
- `.exec-dag-view-native` was `display: none` below 640px, so the removed fallback was already
  invisible on a phone and only reachable when the page had no chart runtime.
- One commit rather than two: the bundle and the exported fixture are generated from both
  files at once, so splitting `ui-kit.js` from the stepper would need a rebuilt intermediate
  bundle. Measured: `node --test scripts/lib/console-bundle.test.js` 1/1,
  `node --test test/console-export.test.mjs` 67/67.
- Pending: the `EditModal` value label (`fieldLabel`, `ui-kit.js`) is created before its widget
  is chosen, so it has no `for` yet — it needs the widget ref, not a blind id.

**Second pass.** Corrections to the earlier map, both from re-reading `origin/main` instead of
the stale tree:

- `doc-step` rows already used a real `<button class="proc-step-toggle">` with
  `aria-expanded` -- the "mouse-only rows" finding was about the *old* table, now deleted.
- The removed table's symbols carried replacement characters instead of an ellipsis or a
  dash, so dropping it only removed broken text; nothing left to fix.

Also found while editing: `.proc-tab-btn` has no rule of its own -- the tabs are styled by the
`.proc-tabbar button` descendant selectors — and there was no `:focus-visible` for them at all,
which a roving-tabindex tablist cannot go without.

**S6 reverted.** CI caught it before I did: `verify` runs four `test/console-procedure-*.test.mjs`
suites that click `.dag-node[data-step]`. Those nodes only exist in `buildNativeGraph`, because
jsdom has no canvas and the chart never draws. The "duplicate renderer" was also the only
testable one. Removing it is still the right destination, but it needs the replacement first: an
interactive step list in the DOM (the SVG node's role, click, Enter/Space, `data-status`,
`aria-label` and `current/selected` classes), then the tests move to it. Restored the function,
its call site and its `display:none` mobile rule; the graph keeps one visual language and the
step toggles remain the real navigation.

The same run also caught a real invariant I had broken: the procedure view must carry **no
`id`** anywhere, because two consoles can be mounted on one page. My tablist had given every tab
and panel a global id. `role=tab`/`aria-selected`/`tabindex` stay; `id`, `aria-controls` and
`aria-labelledby` are gone.

Tests now: view 22, runner-ux 65, artifacts 7, projection 7, console-bundle 1, console-export 67.
The one test I changed asserts the new column order.

**2026-11-28 — ECharts is gone; S1 superseded, S6 done.** PR #967 replaced ECharts 6.1.0 (not
"ECharts 5") with Chart.js 4.4.7 + chartjs-chart-treemap 2.3.0 for charts and native SVG for
diagrams, which reverses S1's "hecho con ECharts". #967 kept an ECharts emulation layer
(`renderChart` took ECharts options, patched `Chart.prototype.getOption`, stubbed
`window.echarts`, fell back to `lib.init`) and drew the flow through it. The audit follow-up
(`odd/tasks/audit-followups-2026-11-28.md`, T4/S5) removed that layer: `renderChart` takes a
native Chart.js config only, and the flow, the Schema tab and the Map neighbourhood are drawn by
`nnConsole.renderGraph` from the console's own spec. Because the SVG draws in jsdom, the flow
nodes now carry the node contract (`data-step`, `data-status`, `data-layer`,
`current/selected/decision`), so the button-list fallback (`buildNativeGraph`) and its CSS were
removed and the four procedure suites click `.nn-graph-node[data-step]` instead: S6 is done.
The pulse is a CSS animation on the current box again (the ECharts `effectScatter` it replaced
was ignored by #967's SVG).

## Visual pass

**S7 (user, verbatim)** -- *"Esto quiero que se implemente"*, over the list of audit findings: wrong token
fallbacks, duplicated selectors, missing `:focus-visible`, no typographic scale, uneven vertical
density, and two greys for the same job.

| ID  | Spec | Status | Evidence |
| --- | ---- | ------ | -------- |
| T9  | S7   | done | 30 `#64748b` values replaced with the real tokens. `--nn-slate` was declared nowhere, so every `var(--nn-slate, #64748b)` had been resolving to slate-500 -- that is why an artifact badge and the rail used two different greys. One left on purpose: the last fallback of a concept-pill colour chain. |
| T10 | S7   | done | `.nn-edit-modal-close`, `.nn-modal-tab-btn` and `.nn-btn` had no focus ring at all; they now use the kit's ring (`2px var(--nn-focus)`) |
| T11 | S7   | **blocked** | The 19 selectors that exist in both `COMPONENT_CSS` and `nn-ui.css` are not all duplicates by accident: `COMPONENT_CSS` exists so a component works without the app sheet. Some pairs agree (`.nn-kpi-card` padding), some do not (`.nn-chip` is `2px 4px 2px 8px` in the kit and `4px 12px` in the sheet). Fixing them one by one changes whichever rule loses today, across 19 selectors, with no way to preview. Needs one decision first: which layer owns component appearance. |
| T12 | S7   | **blocked** | Measured: `nn-ui.css` uses **46 distinct font sizes**, including `0.78/0.76/0.74/0.73/0.72rem` and `12.5/11.5/10.5px`. Collapsing that to a 5-step scale touches ~300 declarations and repaints every screen. It needs a preview loop, not a blind edit. |
| T13 | S7   | done | One rank scale (`--nn-rank-pad/gap/line/dot`) applied to both the timeline row and the graph node: 14px name, 20px line, 10px dot, 6px vertical band in either column. Measured with `scripts/preview/`: only the procedure view moved (14.8% narrow / 8.75% wide), the other eight at 0% |

The two blocked items are not laziness: both are "change what the user sees" jobs, and this session has no
way to look at the rendered result before committing. T9 and T10 change only values that were provably
wrong (a fallback for a token that never existed, a missing ring).

**2026-11-30 — T13 done, and the view it measured was not rendering.**

Before touching padding I opened `scripts/preview/` and pointed it at the procedure view, which is
when the real finding surfaced: **the Procedures view did not mount at all on `origin/main`
`33900d7c5`**. It failed with `nn-console: renderChart takes a Chart.js config { type, data, options }`.
`render-procedure-stepper.js` still built an ECharts option (`animation`, `grid`, `xAxis`, `series`)
in `flowOption()` and handed it to `runtime.renderChart()`, which has only accepted a Chart.js config
since #967 removed ECharts; `drawChartGraph` guarded for a *missing* `renderChart`, not a *throwing*
one, so the exception escaped the view mount. There was no timeline row and no graph node to pad.

Why CI never saw it: `console-procedure-runner-ux.test.mjs` stubbed `runtime.renderChart` with a
recorder that accepted any shape, and jsdom never runs the real one. **66 tests passed against a view
that rendered nothing.** The suite now asserts the real nodes, and a node list is the only renderer
left (the chart path is deleted, ~450 lines).

Measured with the preview loop at 1440 and 760, before tightening:

| | timeline row | graph node |
|---|---|---|
| name font | 14px | 12px |
| vertical inset | 2px top / 6px in the toggle | 8px |
| line box | 21.7px | 15.6px |
| dot | 10px | 8px |

After: one `--nn-rank-*` scale, 14px / 20px / 10px / 6px in both columns. The loop proves the change is
confined: reverting only the three padding declarations moves the procedure view (14.8% narrow,
8.75% wide) and leaves the other eight views at 0%. The pre-change console cannot even be captured —
its readiness marker (`.proc-stepper .doc-step`) fails, which is the loop doing its job.

Two preview-harness bugs turned up while wiring the view and are fixed with it: `ready` was checked
*before* the tab was activated (so every non-landing view reported its own marker missing), and a view
whose content needs a click had no way to declare it. `ready` now runs after activation, and a view may
declare an `open` selector.


