# DESIGN.md — Pharos (Long Tail · AI Agents)

Design system for the Pharos token due-diligence agent (Superteam × CoinGecko,
AI Agents track). This file is the visual source of truth agents read before
changing any UI. Tokens below are copied from `public/styles.css` (`:root`);
if this file and the CSS disagree, the CSS wins and this file must be fixed.

UI default language is English; Indonesian stays a Settings choice. Server-
generated prose (explanations, conclusions, alert details) stays Indonesian —
a documented limitation, not a style choice.

## 1. Visual Theme & Atmosphere

"Mint Dalam" (Deep Mint): a dark green-black research room. Faint radar rings
glow behind the content, cards are deep green glass with gradients, and the
verdict glows — never flat, never neon. Mood: calm, careful, plain-spoken.
The agent (Leni) does the checking; the user only reads the conclusion.

- Phone-first, single column, chat-first home. No dashboard chrome.
- No wallet, no trading chrome: exactly ONE Trading button per screen.
- Dark only. No light theme (rejected: heavy, breaks the approved design).
- Zero external requests: system fonts only, hand-written SVG only.

## 2. Color Palette & Roles

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#060F0A` | Page background |
| `--surface` | `#0B1A11` | Cards, drawer, inputs |
| `--surface2` | `#0E2016` | Raised surfaces (drawer card, scorebar track) |
| `--text` | `#EAF6EC` | Primary text |
| `--muted` | `#93A996` | Secondary text, labels |
| `--grad1` | `#4ADE80` | Gradient start (mint) |
| `--grad2` | `#14B8A6` | Gradient end (teal) |
| `--danger` | `#F87171` | HIGH verdict, unread alerts, destructive actions |
| `--warn` | `#FBBF24` | WATCH verdict, demo mode, notes |
| `--safe` | `#4ADE80` | LOW verdict, live mode, good diffs |
| `--unknown` | `#64748B` | Unknown state |
| `--border` | `rgba(255,255,255,.09)` | Card / control borders |
| `--border2` | `rgba(255,255,255,.05)` | Row dividers |
| link | `#6EE7B7` | Links, source labels |

Gradients (always `grad1 → grad2`, never flat fills for primary actions):

- Primary buttons: `linear-gradient(100deg, grad1, grad2)`, white text.
- Chat primary action / composer submit: `linear-gradient(135deg, grad1, grad2)`,
  dark green text `#06281A`.
- Cards: `linear-gradient(165deg, #132619, #0B1A11 55%, #08130C)`.
- Agent bubbles: `linear-gradient(155deg, #122A1C, #0B1A11 70%)`.
- Page background: three radial glows (`rgba(20,184,166,.22)` top-right,
  `rgba(74,222,128,.16)` top-left, `rgba(20,184,166,.14)` bottom) over `--bg`,
  plus the fixed `.bg-rings` radar SVG (520px, opacity `.5`, behind content).

Verdict badges (pill, 12px, weight 800, letter-spacing .04em):

- HIGH: gradient `#F87171 → #FBBF24`, glow `0 0 18px rgba(248,113,113,.45)`.
- WATCH: transparent, `--warn` text + border, amber glow.
- LOW: transparent, `--safe` text + border, green glow.
- UNKNOWN: transparent, `#94A3B8` text + border, no glow.

## 3. Typography Rules

No webfonts. System stack everywhere (zero external requests):

- UI: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Addresses / hashes: `ui-monospace, Menlo, Consolas, monospace`, 11.5px,
  muted, `word-break: break-all`.

| Element | Size / line-height | Weight |
| --- | --- | --- |
| H1 (screen title) | 20px / 1.3 | 800 (inherited bold) |
| H2 | 17px | 800 (inherited bold) |
| Card H3 | 15px | 800 (inherited bold) |
| Body | 15px / 1.55 | 400 |
| Chat bubble | 14px / 1.6 | 400 |
| Lead / meta | 13.5px | 400, muted |
| Small / hints | 12.5px | 400, muted |
| Brand name | 16px / 1.2 | 800; sub-line 11px / 500 muted |
| Badge / mode pill | 11–12px | 700–800 |
| Buttons | 14px | 700 (primary), 600 (ghost) |

Language is plain and lay: questions, not jargon ("Bisakah dijual?" beats
"honeypot simulation"). Technical labels live only in the engine, never as
user-facing headings.

## 4. Component Stylings

- **Logo** (`public/logo.png`, 34px in header + drawer, favicon): "Pharos" —
  dark Mint Dalam circle, one handwritten "P" in the mint gradient
  (`#4ADE80 → #14B8A6`). Circle shape follows the Muse app icon. The
  previous "Keluarga Leni" mark is kept at
  `~/workspace/longtail/gambaran-logo/arah-b-keluarga-leni.svg`; R1
  "Cincin Vonis" is kept at `~/workspace/longtail/logo-r1-cincin.svg`.
- **Mascot Leni**: mouthless mint sphere; expressions by eyes ONLY.
  Base = slanted pills; LOW = senang arcs; WATCH = waspada lirik (sideways
  glance); HIGH = serius tegak (upright). Faces are inlined in `app.js`
  (`LENI`, `leniFace()`); sources: `leni-v4c-mint.svg`,
  `leni-c-senang-nomulut.svg`, `leni-c-khawatir-lirik.svg`,
  `leni-c-serius-tegak.svg`. Sizes: 52px beside bubbles, 56px in memo hero.
  Chat rows carry no avatar — one 56px Leni header (`.leni-top`, face +
  "Leni" name pill) is centered at the top of the thread. Bob animation
  both off under `prefers-reduced-motion`.
- **Cards**: 17px radius, 1px `--border`, padding 14px, margin-top 12px,
  shadow `0 18px 40px rgba(0,0,0,.5)` + inset top highlight
  `inset 0 1px 0 rgba(255,255,255,.07)`.
- **Buttons**: pill radius 999px. Primary = gradient (see §2). Ghost =
  transparent + `--border`. Pill-btn = translucent white + border. Chips =
  green tint `rgba(74,222,128,.10)` + green border, 8px 13px. Toggle `.tf`:
  active state is inverted (`--text` bg, `--bg` text).
- **Chat bubbles**: 16px radius, max-width 88%; agent bubble has a 4px
  bottom-left corner, green border `.22`; user bubble 4px bottom-right,
  green-tint gradient. Candidate buttons (`.cand`): surface bg, 14px radius,
  34px dot with gradient tint. The dot shows the coin logo via `/api/logo`
  when the candidate carries `imageUrl`, letter fallback otherwise; the
  confirm card reuses `.memo-logo` the same way.
- **Composer**: sticky bottom, fades from transparent to `--bg`. Pill bar:
  1.5px border `rgba(74,222,128,.45)`, outer glow ring
  `0 0 0 4px rgba(74,222,128,.06)`, 44px round gradient submit. Input +
  submit ONLY — no hamburger in the composer (drawer opens from the header).
- **Drawer** (left slide panel, global on all screens): 280px / max 84vw,
  `--surface` bg, slides from `translateX(-105%)`, overlay `rgba(0,0,0,.55)`.
  Header = logo + brand + close ×. Mode card, `MENU` label (12px, muted,
  letter-spacing .12em), icon rows (20px emoji + label), active row =
  `--surface2` + border. Alert badge lives on the Peringatan row.
- **Evidence rows**: label muted left, value bold right; ledger gap 14px,
  preview gap 8px minimum. Foldable rows (`.evx`) reveal detail on tap.
- **Scorebar**: 8px track (`--surface2`), gradient fill, score text beside it.
- **Chart card**: bordered box, 24h/7d toggle, caption + note linking to
  GeckoTerminal. Demo mode shows the recorded Bonk/Jupiter OHLCV series
  (labelled with its recording time); tokens without a recorded series keep
  an honest "unavailable" card.
- **Inputs**: 14px radius, `--surface` bg; focus border becomes `--grad2`.
- **Mode badge**: pill; demo = amber text/border, live = green text/border.
  Never show a key. Tags `Recorded` (amber dashed) / `Live` (green dashed).
- **Alerts**: left border 3px amber; unread = red border + `--surface2` bg.

## 5. Layout Principles

- `.phone`: max-width 430px, centered, side padding 16px, `min-height:
  100dvh`, flex column. Content never wider; no breakpoints by design.
- Header: 40px round drawer button, 34px logo, brand (name + sub-line
  "Token Research Agent · Solana"), mode badge right.
- Chat-first home: greeting bubble → example chips → candidates → full-address
  confirm → 5-step progress → memo card. Pasting a raw address skips the
  candidate/confirm steps.
- Memo order (fixed): hero (coin logo + name + badge + score + Leni) →
  chart → money framing → 7-row evidence preview → meta → conclusion →
  platform links → actions → threshold card → 3 foot rows
  (Riwayat / Pengingat / Peringatan). The 4-stat grid was removed; do not
  bring it back.
- Composer always pinned to the bottom: the chat column fills the full
  screen height (flex chain `main` → `.chat-wrap` → `#chatMsgs`).
- Minimum gaps: 8px in previews, 14px in the evidence ledger.
- One Trading button per screen (chat card + memo actions). Never two.

## 6. Depth & Elevation

Depth is felt, not subtle — but cheap on a low-end phone:

- Cards and chat cards: deep shadow `0 18px 40px rgba(0,0,0,.5)` + inset
  top highlight. Chat-card border is green `.28` (stronger than card border).
- Glow, not blur: verdict badges and the composer ring glow with colored
  shadows (see §2/§4). The radar background sits at `z-index: 0` under the
  content (`z-index: 1`) and never intercepts clicks (`pointer-events: none`).
- Glass is used ONLY on hero elements (`.glass-hero`: `blur(14px)` +
  displacement filter `url(#lg-memo)`, tint `rgba(11,26,17,.72)`, specular
  inset shadows; `.glass-input`: `blur(13px)`). No new `backdrop-filter`
  anywhere else — perf budget for the Vivo Y21. `@supports` fallback:
  plain `--surface`, refract layer hidden.
- Drawer overlay dims (`rgba(0,0,0,.55)`), drawer slides in .25s ease.

## 7. Do's and Don'ts

Do:

- Keep gradients: backgrounds, cards, and buttons are gradients, never flat.
- Keep approved parts exactly as approved (logo, Leni faces, Mint Dalam).
  A request to change one element is never permission to rewrite the whole.
- Keep demo honest: never-run checks read "unknown", never "failed".
- Keep wording plain and lay; keep the verdict logic deterministic
  (the LLM never decides).
- Show every revision in chat with screenshots before changing the app.

Don't:

- Don't add a light theme, currency settings, or key/wallet settings
  (all rejected: heavy, break the design, or violate the no-wallet rule).
- Don't add new `backdrop-filter` / blur surfaces (perf).
- Don't put text inside the logo mark; don't redraw Leni with a mouth;
  don't swap a Leni face for another expression off-mapping (§4).
- Don't copy another brand's look (the awesome-design-md files are
  reference for the *format*, not artwork to paste in).
- Don't add a second Trading button, a bottom nav bar, or a hamburger
  in the composer (all removed by explicit order).
- Don't use brand fonts named in reference files (SF Pro, Söhne,
  SoDoSans, SpotifyMix…) — they are licensed. System stack only.

## 8. Responsive Behavior

Single-column by design; there are no breakpoints. Behavior rules:

- 430px column centers on wider screens; drawer caps at 84vw on narrow ones.
- Touch targets: 40px drawer button, 44px composer submit, 36px drawer
  close, chips ≥ 8px padding.
- Composer stays pinned at the bottom for short and long threads alike.
- `prefers-reduced-motion: reduce` disables Leni's bob + blink.
- `backdrop-filter` unsupported → glass falls back to plain `--surface`.
- Long addresses wrap (`word-break: break-all`); values never overflow
  their rows (ledger values cap at 46% width).

## 9. Agent Prompt Guide

Quick reference (copy the values, don't paraphrase them):

- bg `#060F0A` · surface `#0B1A11` · surface2 `#0E2016` · text `#EAF6EC` ·
  muted `#93A996` · gradient `#4ADE80 → #14B8A6` · danger `#F87171` ·
  warn `#FBBF24` · safe `#4ADE80` · border `rgba(255,255,255,.09)`.
- Font: system stack, 15px/1.55. Radius: cards 17px, pills 999px.
- Logo: `public/logo.png` (Pharos mark). Mascot: `LENI` in `app.js`, eyes only, no mouth.

Ready-to-use prompts:

- "Build this screen in the Mint Dalam style: deep Mint gradient card,
  glowing verdict badge, chat-first, system font, no external requests."
- "Add a screen to the Pharos app following DESIGN.md: 430px column,
  drawer navigation, one Trading button max, demo mode must stay honest."
- "Change only the named element. Keep the logo, Leni faces, and all other
  approved parts byte-identical."

Files that own the design: `public/styles.css` (`:root` + components),
`public/index.html` (shell, header, drawer), `public/app.js` (`LENI`,
`leniFace`, `I18N`), `public/logo.png`. Design decisions themselves were
approved by Kang in chat; this file records them, it does not invent them.
