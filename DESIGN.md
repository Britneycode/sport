# Design System: 运动健身 (`Britneycode/sport`)

## 1. Visual Theme & Atmosphere

A restrained, daytime high-contrast utility interface built for real training environments and daily admin operations. The atmosphere is calm, direct, and instrument-grade: light neutral canvas (`#F7F8FA`), crisp charcoal ink (`#18181B`), `1px` hairline dividers, generous whitespace, and one disciplined pine-teal accent (`#0F766E`).

* **Density:** Daily App Balanced (`5/10`) for mini-program `运动健身/`; Structured Workspace (`7/10`) for admin `AI运动健身管理后台/`.

* **Variance:** Asymmetric functional layout (`5/10`) driven by user intent, never centered marketing templates or equal 3-column card walls.

* **Motion:** Functional, calibrated CSS transitions only (`4/10`). Every transition communicates a state change, spatial continuity, or tactile confirmation (calibrated enter/exit easing curves, concentric sliding indicators, row collapse on delete, and smooth `grid-template-rows` disclosure).

* **Dark Focus Mode (Motivated Exception):** Only `course-detail` switches to high-contrast dark mode (`#111315` canvas, `#F4F4F5` ink, `#2DD4BF` accent) when an active workout timer is running, turning the dark surface itself into a clear state signal.

## 2. Color Palette & Roles

### Daytime Default (Mini-Program & Admin)

* **Cool Canvas** (`#F7F8FA`) : Primary page background surface

* **Pure Surface** (`#FFFFFF`) : Primary content sheet, list container, and modal surface

* **Subtle Well** (`#F1F3F5`) : Secondary input fill, skeleton block base, and pressed row feedback

* **Charcoal Ink** (`#18181B`) : Primary headings, body text, and key numeric values (never `#000000`)

* **Muted Slate** (`#52525B`) : Secondary body copy, timestamps, and metadata (WCAG AA > 7:1 on `#FFFFFF`)

* **Quiet Stone** (`#71717A`) : Tertiary hints, empty-state helper copy, and inactive icons

* **Hairline Border** (`#E4E4E7`) : `1px` structural dividers and flat input borders

* **Pine Teal** (`#0F766E`) : Single primary accent for primary CTAs, active tabs, focus rings, and completion progress (hover `#115E59`, soft tint `#F0FDFA`)

* **Exception Red** (`#DC2626`) : Error states, destructive warnings, and failed sync alerts only (soft tint `#FEF2F2`)

* **Degraded Amber** (`#B45309`) : Fallback/offline degraded status bars and overdue warnings only (soft tint `#FFFBEB`)

### Active Workout Focus Mode (`course-detail` Running State Only)

* **Obsidian Slate** (`#111315`) : Active workout full-bleed background

* **Elevated Charcoal** (`#1A1D21`) : Secondary control surface and rest countdown band

* **Soft Alabaster** (`#F4F4F5`) : Primary timer digits and active movement title

* **Cool Ash** (`#A1A1AA`) : Secondary cues and next-exercise preview

* **Dark Hairline** (`#27272A`) : `1px` structural dividers in dark focus view

* **Focus Teal** (`#2DD4BF`) : Active progress bar, primary play/pause ring, and highlight state

## 3. Typography & CJK/Latin Details

* **Font Stack (Max 1 Primary Sans Family):** `'DM Sans', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif`

* **CJK + English Mixing Hygiene:**

  * Apply `text-wrap: balance` to headings and `text-wrap: pretty` to body paragraphs to prevent orphan Chinese characters.

  * Keep explicit breathing space between CJK text and Latin/numeric tokens (`15 分钟`, `21.4 BMI`, `Ctrl + K`).

  * Use `font-variant-numeric: tabular-nums` on all timers, durations, BMI, calories, completion counts, and admin table columns so live updates never cause horizontal jitter.

* **Strict Body Scale (3 Body Steps + Exempt Primary Display):**

  * **Primary Display (`<h1>` / Active Timer):** `24px–28px` (`1.5rem–1.75rem`), weight `600`, letter-spacing `-0.02em`, line-height `1.25` (Workout timer digits: `64px`, weight `600`, `tabular-nums`)

  * **Section Heading (`--text-heading`):** `17px`, weight `600`, letter-spacing `-0.01em`, line-height `1.35`

  * **Body & Lists (`--text-body`):** `14px`, weight `400` / `500`, line-height `1.6`, max-width `65ch`

  * **Compact Metadata (`--text-sm`):** `13px`, weight `400` / `500`, line-height `1.45` (zero `< 13px` text above the fold)

* **Hierarchy Discipline:** Differentiate subheadings, labels, and buttons through weight (`500`/`600`) and neutral ink contrast (`#18181B` vs `#52525B`) instead of inventing extra intermediate font sizes. Keep all UI labels in plain sentence case.

* **Banned Fonts:** `Inter`, generic serif fonts (`Times New Roman`, `Georgia`, `Garamond`), and tracked-out `ALL CAPS` kickers.

## 4. Iconography (`<sport-icon>`)

* **Zero Emoji Policy:** Emojis are strictly forbidden as UI icons across all `.vue` templates, tabs, toast messages, and admin tables.

* **Unified Stroke Spec:** Encapsulate a shared `<sport-icon name="..." :size="18" color="currentColor" />` component based on Lucide monochrome line icons:

  * Fixed `stroke-width: 1.75`

  * `stroke-linecap: round`, `stroke-linejoin: round`, `fill: none`

  * Size steps: `16px` (inline metadata), `18px` (buttons & list actions), `20px` (navigation tabs), `24px` (empty-state focal mark)

* **uni-app Implementation:** Render via mini-program compatible base64 SVG data-URI `mask-image` (inherits `background-color: currentColor` cleanly across H5, App, and WeChat Mini-Program) with zero external CDN runtime dependency.

## 5. Component Stylings & Interaction Patterns

* **Concentric Corner Radii (`R_outer = R_inner + padding`):** Maintain strict geometric continuity between nested surfaces. Example: `padding: 3px` + `R_inner: 7px` = `R_outer: 10px` on segmented controls; `padding: 10px` + `R_inner: 6px` = `R_outer: 16px` on floating recovery bars.

* **Flat Hierarchy (Zero Nested Cards):** Replace card-in-card nesting and colored top bars with full-width flat sheets separated by `1px solid #E4E4E7` dividers and `16px–24px` whitespace rhythms.

* **Buttons:** Flat solid fill (`#0F766E` with `#FFFFFF` text) for the single primary action per view; flat neutral border (`1px solid #E4E4E7`, `#FFFFFF` bg, `#18181B` text) for secondary actions; minimum `44px` tap target height. Tactile `transform: scale(0.98)` on `:active`. Zero outer glows or gradients.

* **Optimistic Updates, Tactile Exit & 5-Second Undo Snackbar:**

  * Reversible actions (completing/unchecking a plan item, deleting a single workout record, adjusting weekly target, logging a quick check-in) mutate UI state immediately with zero modal confirmation.

  * **Tactile Delete Exit:** Deleting a list row first animates a crisp horizontal shift (`translateX(-12px)`), opacity fade, and smooth `grid-template-rows: 1fr -> 0fr` collapse (`200ms` exit easing) so neighboring rows settle without jumping. Clicking `撤销` smoothly restores the row in place.

  * **Overlay Space Avoidance:** Display a single bottom Undo Snackbar (`#18181B` surface, `#FFFFFF` text, `撤销` action in `#2DD4BF`, thin `2px` bottom progress line counting down `5000ms`). When `active-session-bar` is also visible, automatically lift the snackbar above it so overlays never collide.

  * High-risk cascading admin actions (such as deleting a category still referenced by courses) keep an explicit blocking warning showing the exact affected count.

* **Progressive Disclosure & Zero Layout Shift:**

  * `home.vue`: Context-aware single intent header. Automatically prioritizes (1) active interrupted session recovery, (2) today's pending workout with one primary `开始今日训练` button, (3) today completed with `记录 10 分钟拉伸`, or (4) cold-start `选一节 15 分钟入门课`.

  * `course-detail.vue`: Opens with duration, difficulty, target area, and `开始跟练`. Exercise step breakdown expands smoothly via `grid-template-rows: 0fr -> 1fr` (zero jump). Starting a workout transitions **in place** to dark focus mode; leaving mid-session collapses cleanly into `active-session-bar.vue`.

  * `ai-plan-card.vue`: Shows today's assignment and one concise coaching cue by default; full 7-day schedule expands smoothly on demand.

* **Edge States (First-Class Parity):**

  * **Cold-Start Empty:** Linear icon anchor + plain explanation + one direct verb button (`选一节 15 分钟入门课`, `录入身高体重`).

  * **Skeleton Loaders:** Proportional neutral blocks (`#F1F3F5`) matching exact row/header geometry (zero layout shift on data arrival); zero centered circular spinners.

  * **Degraded / Offline AI Plan:** Show an amber exception banner (`当前使用基础模板计划` + `重试更新`) only when degraded; never display backend, cloud function, or API error strings.

  * **Interrupted Session Recovery:** Persist set index and elapsed time; offer `继续第 X 组` or `结束本次` without losing progress.

## 6. Craft & Micro-Interaction Spec (Vibe Design Principles)

Grounded in functional craft details from [Vibe Design Tips](https://vibedesign.tips/) while filtering out decorative eye-candy (no liquid glass blur, no 3D tilt, no shockwave halos):

* **Calibrated Easing Curves:**

  * Enter / expand: `cubic-bezier(0.22, 1, 0.36, 1)` (`220ms`)

  * Exit / collapse: `cubic-bezier(0.4, 0, 1, 1)` (`180ms`)

  * Sliding indicator / state switch: `cubic-bezier(0.2, 0.8, 0.2, 1)` (`200ms`)

  * Tactile press: `transform: scale(0.98)` (`100ms`), never `transition: all`

* **Spatial Continuity Indicators:** Bottom tab bar uses a sliding top hairline indicator (`transform: translateX()`) and segmented controls use a sliding active pill so navigation feels physically connected.

* **Native Mobile Feel:** Apply `touch-action: manipulation`, `overscroll-behavior: contain`, `user-select: none` on interactive chrome/timers, and `>= 44px` hit areas.

* **Overflow Handling:** Single-line titles truncate cleanly with `text-overflow: ellipsis` inside `min-width: 0` flex children; horizontal toolbars scroll smoothly without wrapping into multi-row clutter.

## 7. Phase 2 Admin Keyboard-First & Command Palette Spec (`AI运动健身管理后台/`)

* **Global Command Palette (`Cmd+K` / `Ctrl+K`):** Jump to Dashboard, Courses, Categories, Records, or trigger `新建课程`, `新增分类`, `导出记录` directly from keyboard.

* **List & Table Navigation:**

  * `/` : Focus search input

  * `J` / `K` or `ArrowDown` / `ArrowUp` : Move active row highlight

  * `Enter` : Open selected course/record detail or edit drawer

  * `N` : Create new item in current module

  * `Cmd+Z` / `Ctrl+Z` : Trigger active Undo Snackbar rollback

  * `Esc` : Close modal, drawer, or command palette

* **Table Rules:** Sticky single-line header, `1px` row dividers, `tabular-nums` on counts/durations/dates, status badges reserved strictly for abnormal rows (e.g., missing video URL, unpublished draft error).

## 8. Seven Film-Director Laws (Mandatory Pre-Merge Audit Gate)

1. **Motivation:** Delete every gradient, box-shadow, blur, or animation that does not communicate a state change or guide attention.

2. **No Eyebrows:** Never place `// 01 — STATUS: OPTIMAL`, `01/04`, or `ALL CAPS` decorative kickers above headings.

3. **Exception-Only Status:** Never place breathing green dots or `LIVE` / `VERIFIED` / `SYNCED` badges on static content; status indicators exist strictly for errors, overdue items, or degraded states.

4. **Zero Stack Leakage:** Never expose implementation details, frameworks, or prompts in UI copy (no `uniCloud`, `OpenAI`, `API_KEY`, `本地运行`, `无后端`).

5. **Direct Verb Copy:** Delete marketing fluff (`赋能`, `释放潜能`, `指挥中心`, `智能引擎`, `开启蜕变`); use plain verbs (`开始训练`, `重新生成`, `删除`, `撤销`).

6. **Flat Containment:** Never nest cards inside cards or add colored top accent bars; separate sections with whitespace, typographic hierarchy, and `1px` hairlines.

7. **Icons & Domain Fit:** Zero emojis anywhere in UI chrome; use uniform `1.75px` monochrome line icons (`<sport-icon>`) and daytime athletic-tool restraint (no purple-blue neon or vintage warm-paper templates).
