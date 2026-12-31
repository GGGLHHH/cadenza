# Changelog

All packages of this repository share one version. Each section is written at release time from the commits since the previous tag, by `pnpm release` (see bump.config.ts).

## v0.14.0

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.13.2...v0.14.0)

### 🔥 Fewer renders, a lighter first screen

No API changed, and the components look and behave as before, except for two things inside `DataTable` cells and `InfiniteSelect` rows. A cell is now rendered again only for a new `cell` function, a new item, or a result that differs from what it shows; a row likewise, with `renderItem`. So check for these:

- **A component in a cell that reads something by itself while it renders is no longer refreshed along with the table**: the clock, a module variable, an i18next instance as react-i18next's `<Trans>` does. Read the value in `cell` and pass it down, let the component subscribe to it, or give the column a new `cell` when it changes.
- **The callbacks it gets under `on…` are functions that forward to yours**, so that a press calls the latest one even in a cell that was not rendered again. Comparing one with `===` to another function no longer works, and a function named `on…` that is called while rendering (like antd's `onRow`) does not render the cell when it alone changes.

Nothing else needs a change: `cell` is still called on every render, so what it reads is current, and an item changed in place is noticed. What is worth knowing:

- **Tables profit when `cell` is the same function between renders.** Keep the column definitions outside the component or in `useMemo`, and the callbacks they use in `useCallback`; with a new `cell` every time a table renders as much as before. Wrapping the columns in new objects on the way (`columns.map(column => ({ ...defaults, ...column }))`) is fine.
- **`Spinner` runs on the browser's `animate()` instead of Motion**, with the same shape and timing, and stands still inside a hidden `LoadingOverlay` or an idle `Button`. `TooltipProvider` is a module of its own. An app whose entry uses only these no longer has Motion and the popups in it.

### 🔥 Performance

- **ui:** Render a table cell again only when its content changes ([1192ff0](https://github.com/GGGLHHH/cadenza/commit/1192ff0))
- **ui:** Stop walking every loaded row on each render of a table ([6e4edf9](https://github.com/GGGLHHH/cadenza/commit/6e4edf9))
- **ui:** Render only the rows of an InfiniteSelect that changed ([c992671](https://github.com/GGGLHHH/cadenza/commit/c992671))
- **ui:** Run the spinner without Motion ([c3dd58e](https://github.com/GGGLHHH/cadenza/commit/c3dd58e))
- **ui:** Stop the spinner of a hidden loading overlay ([e807b4c](https://github.com/GGGLHHH/cadenza/commit/e807b4c))
- **ui:** Give the tooltip provider a module of its own ([6225d48](https://github.com/GGGLHHH/cadenza/commit/6225d48))
- **ui:** Move the sidebar highlight without rendering the buttons ([ab8362c](https://github.com/GGGLHHH/cadenza/commit/ab8362c))

### 📖 Documentation

- **changelog:** Describe the render and size savings ([d3884cb](https://github.com/GGGLHHH/cadenza/commit/d3884cb))

## v0.13.2

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.13.1...v0.13.2)

### 🩹 Fixes

- **ui:** Show the sidebar rail and token names in the library tooltip ([2b88dab](https://github.com/GGGLHHH/cadenza/commit/2b88dab))

## v0.13.1

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.13.0...v0.13.1)

### 🩹 Fixes

- **ui:** Keep the dialog's gap when a form wraps the fields and footer ([b4eb82f](https://github.com/GGGLHHH/cadenza/commit/b4eb82f))

### 📦 Build

- **deps:** Bump the minor-and-patch group with 2 updates ([#40](https://github.com/GGGLHHH/cadenza/pull/40))
- **deps:** Bump semver for the redos advisory ([a91de78](https://github.com/GGGLHHH/cadenza/commit/a91de78))

## v0.13.0

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.12.2...v0.13.0)

### ⚠️ Motion 15

The packages now build on `motion` 15. The components look and behave as before; what an app has to do:

- **Move `motion` to 15 together with this release**, if the app depends on it itself. With two majors installed, both end up in the bundle, and `MotionGlobalConfig` reaches only one of them.
- **A closing popup is `inert`.** While a dialog, tooltip or collapsible animates out it can no longer be focused or clicked. A test that clicks or queries by role on its way out has to wait for it to be gone instead.
- **Check your own drawn strokes.** For a shape that animates `pathLength` with a round `strokeLinecap`, set `pathSpacing: 1` beside it. Without it Motion 15 shows a dot at the end of the path while the stroke draws. The icons of this library already do.
- **Check your own SVG shapes that animate a whole `transform` string.** Set `transformBox: 'fill-box'` and `transformOrigin: '50% 50%'` on them: Motion 15 no longer adds these, and the shape turns around the corner of the `viewBox`.

Layout and drag code now loads the first time something uses it, so a page that does neither downloads about 10 kB less (gzip). The data table's column picker follows the pointer exactly while a column is dragged; it used to sit about 5px off.

### 📦 Build

- **deps:** ⚠️  Move to motion 15 ([e7027fb](https://github.com/GGGLHHH/cadenza/commit/e7027fb))

#### ⚠️ Breaking Changes

- **deps:** ⚠️  Move to motion 15 ([e7027fb](https://github.com/GGGLHHH/cadenza/commit/e7027fb))

## v0.12.2

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.12.1...v0.12.2)

### 📦 Build

- **oxc:** Share the lint, format and tsconfig rules as a package ([5ed6246](https://github.com/GGGLHHH/cadenza/commit/5ed6246))

## v0.12.1

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.12.0...v0.12.1)

### 🩹 Fixes

- **ai:** Move to katex 0.19 for the prototype pollution advisory ([faf12f9](https://github.com/GGGLHHH/cadenza/commit/faf12f9))

### 📦 Build

- Move from eslint to oxlint with strict rules ([5dd2b1b](https://github.com/GGGLHHH/cadenza/commit/5dd2b1b))
- **deps:** Bump skills to 1.11.0 for the tar advisories ([d016746](https://github.com/GGGLHHH/cadenza/commit/d016746))
- **deps:** Bump the december updates ([a417c88](https://github.com/GGGLHHH/cadenza/commit/a417c88))
- **docs:** Move to fumadocs-mdx 16 ([443617e](https://github.com/GGGLHHH/cadenza/commit/443617e))

## v0.12.0

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.11.2...v0.12.0)

### ⚠️ `@gedatou/cadenza-ai` moves to TanStack AI 1.x

The ai package now builds on `@tanstack/ai` 1.11 and the 1.x line of every adapter. 1.0 removed the APIs 0.x had deprecated, so an app on this release follows TanStack AI's "Upgrade to 1.0" guide for its own code. Through this package that comes to:

- **Move every `@tanstack/ai*` package to 1.x together.** A 1.x client needs a 1.x server.
- **Pass a `threadId` to every chat and generation hook.** `useChat`, `useSummarize`, `useTranscription` and `ChatClient` no longer make one up. Use a stable id per conversation: a new id on every render starts a new conversation.
- **Stop passing `addToolApprovalResponse` to `TranscriptProvider`.** The client function behind it is gone. Approvals are answered through `interrupts`; an `approval-requested` part with no live interrupt (history restored after a reload) renders no buttons.
- **The summarize and title routes need the run envelope.** `createSummarizeHandler` and `createTitleHandler` read their input from `forwardedProps` and answer 400 without `threadId` and `runId`, as `createTranscriptionHandler` does. The hooks send all of that already; only a hand-written client posting `{ data }` or the bare input has to change.
- **Scripted runs send a thinking signature as `REASONING_ENCRYPTED_VALUE`.** The `reasoning()` step no longer emits `STEP_STARTED` / `STEP_FINISHED`.
- **Two new part types.** `PartRenderers` gains `activity` and `subagent`. Neither has a built-in view; each renders only once its renderer is registered.
- **Model catalog.** Ten ids the adapters no longer list are gone: `gpt-5.6` (OpenAI), `claude-opus-5-fast` and `claude-opus-4-1` (Anthropic), `qwen/qwen3-max` (OpenRouter), `alibaba/qwen3-max` (Vercel AI Gateway), `pixtral-large-latest` (Mistral), and on Groq `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `qwen/qwen3-32b` and `moonshotai/kimi-k2-instruct-0905`. Groq gains `qwen/qwen3.8-27b`. A selection stored in the browser that still names one of them no longer matches the catalog, and the chat route answers `unknown_model` until another model is picked.

The DeepSeek preset sends the same requests as on 0.x. It now lays out a conversation's history itself instead of leaning on TanStack's OpenAI base, whose 1.x layout DeepSeek has not been run against, and a test compares every request with the ones captured before the move.

### 🚀 Enhancements

- **ai:** ⚠️  Move to TanStack AI 1.x ([6f83c7d](https://github.com/GGGLHHH/cadenza/commit/6f83c7d))

### 📖 Documentation

- **changelog:** Describe the move to TanStack AI 1.x ([06041e0](https://github.com/GGGLHHH/cadenza/commit/06041e0))

### 📦 Build

- **skills:** Move from skills-npm to skills sync ([3d94169](https://github.com/GGGLHHH/cadenza/commit/3d94169))

#### ⚠️ Breaking Changes

- **ai:** ⚠️  Move to TanStack AI 1.x ([6f83c7d](https://github.com/GGGLHHH/cadenza/commit/6f83c7d))

## v0.11.2

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.11.1...v0.11.2)

### 🩹 Math formulas in `@gedatou/cadenza-ai`

`@gedatou/cadenza-ai/styles.css` took the `katex` stylesheet from a newer line (^0.18, then ^0.19) than the `katex` that renders the formulas, the ^0.16 inside `@streamdown/math`. The two only fit within one 0.x line, so superscripts and subscripts came out at full size, overlines were missing and the limits of a sum were too large. This has been the case since the package was first released in 0.7.1.

The package now depends on `katex` ^0.16.27, the same range as `@streamdown/math`. Nothing to change in your app, unless you pinned or overrode `katex` yourself: keep it on 0.16.x until `@streamdown/math` moves.

### 🩹 Fixes

- **ai:** Pair the katex stylesheet with the katex that renders ([bdb71af](https://github.com/GGGLHHH/cadenza/commit/bdb71af))

### 📖 Documentation

- **changelog:** Explain the katex stylesheet fix ([afdd192](https://github.com/GGGLHHH/cadenza/commit/afdd192))

### 📦 Build

- **deps:** Bump the minor-and-patch group with 3 updates ([#24](https://github.com/GGGLHHH/cadenza/pull/24))
- **deps:** Refresh four transitive dependencies with security fixes ([7261f5a](https://github.com/GGGLHHH/cadenza/commit/7261f5a))

## v0.11.1

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.11.0...v0.11.1)

### ⚠️ Back to motion 14

0.11.0 moved `@gedatou/cadenza-ui` and `@gedatou/cadenza-icons` to `motion` ^15. That was a mistake: `@animate-ui/react`, the animation layer under both packages, declares `motion` ^14 as its peer and has not been released against 15, which changes behaviour it relies on (SVG values written as styles instead of attributes, a new `pathSpacing` default, exiting elements made inert, layout and drag loaded on demand). Installing 0.11.0 reports an unmet peer dependency.

This release goes back to `motion` ^14. If you moved your app's own `motion` to 15 for 0.11.0, move it back to ^14 so the app keeps a single copy.

### 🩹 Fixes

- **deps:** Go back to motion 14, the range animate-ui supports ([48b1ba2](https://github.com/GGGLHHH/cadenza/commit/48b1ba2))

### 📖 Documentation

- **changelog:** Explain the return to motion 14 ([1f914e2](https://github.com/GGGLHHH/cadenza/commit/1f914e2))

## v0.11.0

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.10.0...v0.11.0)

### ⚠️ motion 15

`@gedatou/cadenza-ui` and `@gedatou/cadenza-icons` now depend on `motion` ^15 (was ^14). Their own API is unchanged.

If your app also imports `motion` itself, move it to ^15 in the same change. Left on 14, the package manager installs both majors side by side and the app ships two copies of the animation runtime — measured on a TanStack Start + Vite 8 app: +146 kB of client JavaScript, +52 kB gzipped.

`@gedatou/cadenza-ai` picks up `@streamdown/code` 2 (was 1); its own API is unchanged too.

### 📖 Documentation

- **changelog:** Note the move to motion 15 ([b451989](https://github.com/GGGLHHH/cadenza/commit/b451989))

### 📦 Build

- **deps:** Bump the github-actions group with 3 updates ([#10](https://github.com/GGGLHHH/cadenza/pull/10))
- **deps:** Update dependencies within their major versions ([e0efc4a](https://github.com/GGGLHHH/cadenza/commit/e0efc4a))
- **deps:** Bump @streamdown/code from 1.1.1 to 2.0.1 ([#18](https://github.com/GGGLHHH/cadenza/pull/18))
- **deps:** Bump motion from 14.6.0 to 15.0.0 ([#19](https://github.com/GGGLHHH/cadenza/pull/19))
- **deps-dev:** Move to vitest 5 and jsdom 31 ([025f108](https://github.com/GGGLHHH/cadenza/commit/025f108))
- **deps-dev:** Move to @antfu/eslint-config 10 ([58d82df](https://github.com/GGGLHHH/cadenza/commit/58d82df))

## v0.10.0

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.9.2...v0.10.0)

### ⚠️ Changed output shape

`@gedatou/cadenza-ui` now ships **one module per component** instead of a single `dist/index.mjs`. The public API, the `exports` map and the types are unchanged — nothing to edit in consuming code — but what a bundler sees is different:

- A consumer with route-level code splitting no longer gets the whole library in the static closure of its entry chunk; each route chunk only carries the components it uses. Measured on a TanStack Start + Vite 8 app: the entry closure went from 1419.6 kB to 1139.5 kB, and the 735 kB all-components chunk is gone. CSS is byte-for-byte the same.
- `'use client'` now sits on each component module rather than on the entry. `index.mjs` deliberately carries no directive, so a Next.js server component that imports one component no longer pulls the whole library into the client bundle.
- Always import from the package entry (`@gedatou/cadenza-ui`); deep imports into `dist/` are not part of the API.

### 🔥 Performance

- **ui:** Emit one module per component so consumers can split by route ([d6db0ca](https://github.com/GGGLHHH/cadenza/commit/d6db0ca))

### 📦 Build

- Use pnpm 12.10.1 ([4b16087](https://github.com/GGGLHHH/cadenza/commit/4b16087))

## v0.9.2

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.9.1...v0.9.2)

### 🩹 Fixes

- **ui:** Keep a submenu's highlight glide from flashing a scrollbar ([3f6147b](https://github.com/GGGLHHH/cadenza/commit/3f6147b))

## v0.9.1

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.9.0...v0.9.1)

### 🩹 Fixes

- **ui:** Replay the press release through the element's own window ([5722180](https://github.com/GGGLHHH/cadenza/commit/5722180))
- **ui:** Hold the replay's constructor and dispatch from the press ([e471427](https://github.com/GGGLHHH/cadenza/commit/e471427))
- **ui:** Keep sidebar labels above a highlight gliding through a sub-menu ([3ae3fe6](https://github.com/GGGLHHH/cadenza/commit/3ae3fe6))

### 📖 Documentation

- **changelog:** Note the ai peer range moving to ui ^0.9.0 ([cfe0786](https://github.com/GGGLHHH/cadenza/commit/cfe0786))
- Put the section order back on the page skeleton ([2ab02dc](https://github.com/GGGLHHH/cadenza/commit/2ab02dc))

## v0.9.0

[compare changes](https://github.com/GGGLHHH/cadenza/compare/v0.8.0...v0.9.0)

### ⚠️ 升级须知

这一版把 `@gedatou/cadenza-ui` 的动效底座整体换成了 [animate-ui](https://animate-ui.com)：弹层的进出场、条目的滑块、按钮的按压、图标都来自它。下面这些改动会影响现有代码。

**删掉的 API**

| 原来 | 现在 |
| --- | --- |
| `TabsViewport` / `TabsViewportProps` / `Tabs` 的 `viewport` | 删除，panel 不再需要容器 |
| `DataPagination` 的 `firstPageLabel` / `lastPageLabel` | 删除，首页、末页按钮也一起去掉了，改成可以直接点的页码 |
| `SelectPopup` / `ComboboxPopup` 的 `render`，`InfiniteCombobox` 的 `popoverProps.render` | 删除，这个元素由 animate-ui 的 Motion 渲染。`popoverProps` 新增了 `transition` / `exitTransition` |

**行为变化**

- `DataPagination` 默认不再显示 `3 / 13` 这段文字，传了 `pageIndicator` 照样显示。
- `TabsIndicator` 改用 Base UI 自带的 `Tabs.Indicator`：没有样式，位置由 `--active-tab-*` 变量决定，不再跟随 hover 和焦点。只要你自己写了一个，animate-ui 的自动指示器就会关闭。
- `InfiniteCombobox` 的弹层改成了 Combobox popup：
  - `InfiniteComboboxOpenChangeEventReason` 换成了 Base UI Combobox 的那一套 reason；
  - 函数形式 `contentClassName` 收到的 state 从 `PopoverPopupState` 变成了 `ComboboxPopupState`；
  - 弹层比按下操作晚一拍挂载。
- 库里的图标全部换成了 animate-ui 的动画图标，外观会有细微差别。图标是新的独立包 `@gedatou/cadenza-icons`（`pnpm add @gedatou/cadenza-icons`）：每个图标以 `XxxIcon` 一个名字导出（props 类型 `XxxIconProps`），默认对读屏隐藏，传 `aria-label` 则不隐藏。

**类型收紧**

各种 Picker 的 `Trigger` / `Clear`、`InputGroupButton`、`SearchFieldClear` 的 `className` 现在只接受字符串。以前类型上允许传函数，但运行时 cva 会把函数吞掉，连 variant 的类名也一起丢掉。所以只有原本就不生效的写法会编译失败，改用 Base UI 写出的 `data-*` 属性来写样式即可。

**依赖**

- 新增 `@animate-ui/react`。它的许可证带 Commons Clause：可以作为依赖使用，但不能把它本身拿去销售。
- `motion` 从 ^13 升到 ^14（animate-ui 的要求）。如果你的项目还在用 motion 13，就会同时装上两份 motion，你自己的 `MotionConfig`（比如 `reducedMotion`）管不到本库的组件，建议一起升到 14。
- `@base-ui/react` 从 ^1.7 升到 ^1.9。
- 新增 `@floating-ui/react`：新发布的 `AvatarGroup` 用到的 animate-ui tooltip 依赖它。
- `@gedatou/cadenza-ai` 对 `@gedatou/cadenza-ui` 的 peer 要求从 `^0.8.0` 变成了 `^0.9.0`。0.x 版本里 `^` 不跨次版本，所以这两个包要一起升级。

### 🚀 Enhancements

- **ui:** Animate the picker popovers with animate-ui ([cf13639](https://github.com/GGGLHHH/cadenza/commit/cf13639))
- **ui:** Move dialog, alert dialog and tooltip onto animate-ui ([2426305](https://github.com/GGGLHHH/cadenza/commit/2426305))
- **ui:** Move select, combobox, dropdown menu and cascader onto animate-ui ([79dbc89](https://github.com/GGGLHHH/cadenza/commit/79dbc89))
- **ui:** Animate the collapsible panel with animate-ui ([cf02741](https://github.com/GGGLHHH/cadenza/commit/cf02741))
- **ui:** ⚠️  Move tabs onto animate-ui's indicator and panel motion ([2c0b784](https://github.com/GGGLHHH/cadenza/commit/2c0b784))
- **ui:** Move the form controls onto animate-ui ([64aef6d](https://github.com/GGGLHHH/cadenza/commit/64aef6d))
- **ui:** Give the time-column cells animate-ui's press ([843614e](https://github.com/GGGLHHH/cadenza/commit/843614e))
- **ui:** Give infinite select animate-ui's highlight and checks ([8703f92](https://github.com/GGGLHHH/cadenza/commit/8703f92))
- **ui:** ⚠️  Open InfiniteCombobox in animate-ui's combobox popup ([f469c03](https://github.com/GGGLHHH/cadenza/commit/f469c03))
- **ui:** Stagger in the rows a load-more appends ([d45e5b6](https://github.com/GGGLHHH/cadenza/commit/d45e5b6))
- **ui:** Give input otp animate-ui's glyph, ring and ripple motion ([d28967a](https://github.com/GGGLHHH/cadenza/commit/d28967a))
- **ui:** Give every button animate-ui's press ([5397703](https://github.com/GGGLHHH/cadenza/commit/5397703))
- **ui:** Hold the button press long enough for a tap to show ([8afdfbf](https://github.com/GGGLHHH/cadenza/commit/8afdfbf))
- **ui:** Echo a too-short press on every animate-ui press ([bc363ce](https://github.com/GGGLHHH/cadenza/commit/bc363ce))
- **ui:** Stretch a tapped switch's thumb like a held one ([0e58298](https://github.com/GGGLHHH/cadenza/commit/0e58298))
- **ui:** Serve animate-ui's animated icons at @gedatou/cadenza-ui/icons ([a8292aa](https://github.com/GGGLHHH/cadenza/commit/a8292aa))
- **ui:** Draw every icon in the library from the animated set ([07a78bf](https://github.com/GGGLHHH/cadenza/commit/07a78bf))
- **ai:** Draw the view's icons from the animated set ([d80a339](https://github.com/GGGLHHH/cadenza/commit/d80a339))
- **ui:** Draw sixteen more shapes the animated set lacks ([a5b162e](https://github.com/GGGLHHH/cadenza/commit/a5b162e))
- **ui:** Publish avatar, breadcrumb, card, label, popover and separator ([b9ff630](https://github.com/GGGLHHH/cadenza/commit/b9ff630))
- **ui:** Build the sidebar on animate-ui's sidebar primitive ([deb5477](https://github.com/GGGLHHH/cadenza/commit/deb5477))
- **ui:** Fade scroll areas with animate-ui's scroll fade ([c0a46a5](https://github.com/GGGLHHH/cadenza/commit/c0a46a5))
- **ui:** ⚠️  Jump to any page from DataPagination ([74e1da2](https://github.com/GGGLHHH/cadenza/commit/74e1da2))
- **ui:** Publish AvatarGroup on animate-ui's avatar group ([8a778eb](https://github.com/GGGLHHH/cadenza/commit/8a778eb))
- **icons:** Publish the animated icons as @gedatou/cadenza-icons, drawn from data ([590cd53](https://github.com/GGGLHHH/cadenza/commit/590cd53))

### 🩹 Fixes

- **ui:** Refuse to open a pending select in the seam ([7fa8e0d](https://github.com/GGGLHHH/cadenza/commit/7fa8e0d))
- **ui:** Build select items on animate-ui's item and indicator ([5194441](https://github.com/GGGLHHH/cadenza/commit/5194441))
- **ui:** Build dropdown menu rows on animate-ui's items ([8a0e912](https://github.com/GGGLHHH/cadenza/commit/8a0e912))
- **ui:** Swap the select trigger's label with animate-ui's value ([6dfb699](https://github.com/GGGLHHH/cadenza/commit/6dfb699))
- **ui:** Use animate-ui's combobox input in infinite select ([7632c4b](https://github.com/GGGLHHH/cadenza/commit/7632c4b))
- **ui:** Keep transform out of the buttons' css transition ([4a78686](https://github.com/GGGLHHH/cadenza/commit/4a78686))
- **ui:** Keep transform out of the toggles' css transition ([453ba70](https://github.com/GGGLHHH/cadenza/commit/453ba70))
- **ui:** Measure the switch thumb's rest width when the press starts ([2b2c534](https://github.com/GGGLHHH/cadenza/commit/2b2c534))
- **ui:** Keep the press off parts animate-ui renders without one ([89fd3ae](https://github.com/GGGLHHH/cadenza/commit/89fd3ae))
- **ui:** Keep infinite select and cascader rows from covering each other's text ([cdfae3c](https://github.com/GGGLHHH/cadenza/commit/cdfae3c))
- **ui:** Lift the collapsible panel's clip once it settles open ([3ecfe69](https://github.com/GGGLHHH/cadenza/commit/3ecfe69))
- **ui:** Fix the type errors in ScrollFade and the arrival ref ([372ef6c](https://github.com/GGGLHHH/cadenza/commit/372ef6c))
- **docs:** Square the stacked code blocks in the preview card ([8a686d0](https://github.com/GGGLHHH/cadenza/commit/8a686d0))

### 💅 Refactors

- **ui:** Replay a too-short press through animate-ui itself ([ee1325c](https://github.com/GGGLHHH/cadenza/commit/ee1325c))

### 📖 Documentation

- Note that motion comes from animate-ui and its licence ([32af849](https://github.com/GGGLHHH/cadenza/commit/32af849))
- Add the animated icons page ([d5b60e2](https://github.com/GGGLHHH/cadenza/commit/d5b60e2))
- Draw every icon on the site from the animated set ([08c5a68](https://github.com/GGGLHHH/cadenza/commit/08c5a68))
- Add the sidebar page with shadcn's examples and the sidebar blocks ([3cc2ad8](https://github.com/GGGLHHH/cadenza/commit/3cc2ad8))
- Fade the site's scrollers and document the new fade ([f346822](https://github.com/GGGLHHH/cadenza/commit/f346822))
- Add the avatar page ([eaf634c](https://github.com/GGGLHHH/cadenza/commit/eaf634c))
- Move the site's copy button, theme toggle and search onto animate-ui ([88c72d4](https://github.com/GGGLHHH/cadenza/commit/88c72d4))
- Give ScrollFade a page of its own ([15e7cc5](https://github.com/GGGLHHH/cadenza/commit/15e7cc5))
- Import the icons from @gedatou/cadenza-icons ([7eb3650](https://github.com/GGGLHHH/cadenza/commit/7eb3650))

### 📦 Build

- **deps:** Bump @base-ui/react to 1.9 and motion to 14 ([156876c](https://github.com/GGGLHHH/cadenza/commit/156876c))
- **deps:** Bump input-otp to 1.5 for animate-ui's peer range ([c006f80](https://github.com/GGGLHHH/cadenza/commit/c006f80))
- **deps:** Meet animate-ui's peer ranges for @shadcn/react and react-aria-components ([24e3daa](https://github.com/GGGLHHH/cadenza/commit/24e3daa))
- Write the changelog from the commits at release time ([860e928](https://github.com/GGGLHHH/cadenza/commit/860e928))
- **deps:** Add @floating-ui/react for the avatar group and animate-ui to the docs ([c6a8827](https://github.com/GGGLHHH/cadenza/commit/c6a8827))

#### ⚠️ Breaking Changes

- **ui:** ⚠️  Move tabs onto animate-ui's indicator and panel motion ([2c0b784](https://github.com/GGGLHHH/cadenza/commit/2c0b784))
- **ui:** ⚠️  Open InfiniteCombobox in animate-ui's combobox popup ([f469c03](https://github.com/GGGLHHH/cadenza/commit/f469c03))
- **ui:** ⚠️  Jump to any page from DataPagination ([74e1da2](https://github.com/GGGLHHH/cadenza/commit/74e1da2))
