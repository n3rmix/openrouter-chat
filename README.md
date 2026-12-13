# OpenRouter Chat

A browser-only chat client for [OpenRouter](https://openrouter.ai). You bring your own API
key. The key stays in the tab, models stream token by token, and every answer shows its cost
and token usage.

No backend. No build-time secrets. The browser calls `https://openrouter.ai/api/v1/*` directly.

## Features

- **Key gate**: validates the key with `GET /key`, optional show/hide, clear errors for 401 and
  network failures, and a disconnect button that wipes all session data.
- **Model picker**: your account models (`GET /models/user`, with fallback to `/models`), search,
  filters (free, images, max price, min context, provider), sorting, pinned favourites, and
  switching models mid-conversation.
- **Streaming chat**: SSE parsing with comment/keep-alive handling, stop button (`AbortController`),
  retries with backoff for 429/5xx, markdown with syntax-highlighted code and copy buttons.
- **Conversations**: sidebar with new/rename/delete, per-conversation system prompt, regenerate,
  edit and resend, JSON, Markdown and Obsidian export.
- **Usage & credits**: key limit progress, account credits (when the key allows it), per-message
  cost and tokens, per-chat and per-model breakdowns, SVG cost chart, session budget guard. Each
  chat shows its own cost in the sidebar and header.
- **Live trace**: animated steps, streamed reasoning, tool calls, web sources and attached files.
- **UX**: light/dark theme, keyboard shortcuts, mobile drawer, toasts, skeletons, ARIA labels.

## Setup

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run test     # unit tests (SSE parser, price conversion, cost aggregation)
npm run build    # typecheck + production build into dist/
npm run preview  # serve dist/ locally
```

Node 20 or newer. Get a key at <https://openrouter.ai/keys>.

## Project structure

```
index.html                 CSP meta tag placeholder, app shell
vite.config.ts             React, Tailwind, CSP injection (dev vs production)
src/
  api/openrouter.ts        typed client: getKey, getCredits, getModels, streamChat, getGeneration
  api/types.ts             API response types
  store/keyVault.ts        single source of truth for the key (never React state)
  store/chatStore.ts       conversations + messages, session persistence
  store/chatActions.ts     send, regenerate, edit-and-resend, trim, stop
  store/modelsStore.ts     model catalogue
  store/settingsStore.ts   theme, model, params, budget, pinned models
  store/usageStore.ts      key info + credits
  store/toastStore.ts      toasts
  utils/sse.ts             incremental SSE parser
  utils/pricing.ts         per-token → per-1M, free detection, USD formatting
  utils/cost.ts            per-message cost and per-model aggregation
  utils/tokens.ts          context estimator and history trimming
  utils/errors.ts          HTTP error → readable message
  utils/export.ts          JSON / Markdown / Obsidian export
  components/              KeyGate, ModelPicker, ChatView, MessageBubble, Composer,
                           UsageDashboard, Sidebar, SettingsPanel, Header, Modal, Toasts
  utils/*.test.ts          Vitest unit tests
```

## Security notes

**Key handling**

- The key lives in a module variable (`src/store/keyVault.ts`) and, when "keep in session" is on,
  in `sessionStorage`. A page reload keeps you signed in; closing the tab removes the key.
- It is never written to `localStorage`, cookies, IndexedDB, the URL or the console. The key input
  is uncontrolled (read from a ref), so the key is not part of the React state tree.
- It is sent only in the `Authorization: Bearer` header to `https://openrouter.ai/api/v1/*`.
- "Disconnect / clear key" removes the key and every `orchat.*` entry in `sessionStorage`, resets
  stores, and stops any running stream.
- Session persistence is a trade-off: `sessionStorage` survives a tab reload and is readable by
  other scripts on the same origin. If you need a stricter mode, turn off "keep in session" at the
  key gate (memory only) or host the app on its own origin.

**Content Security Policy**

The CSP meta tag is injected by `vite.config.ts`, so production stays strict:

```
default-src 'none';
script-src 'self';
style-src 'self' 'unsafe-inline';
connect-src 'self' https://openrouter.ai;
img-src 'self' data: https:;
font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'
```

- No inline scripts, no third-party scripts, no CDNs at runtime. Fonts are system fonts.
- `style-src 'unsafe-inline'` is needed for React inline styles (progress bar widths, highlighted
  code) and for Vite's dev style injection. Styles cannot read the key.
- Dev mode adds `'unsafe-inline'` to `script-src` and the Vite HMR websocket, because
  `@vitejs/plugin-react` injects an inline refresh preamble. The built app does not.

**XSS and markdown**

`react-markdown` renders no raw HTML (no `rehype-raw`), links are rewritten through
`urlTransform` and only `http(s)`/`mailto` survive, external links get
`rel="noopener noreferrer nofollow"`, and images use `referrerPolicy="no-referrer"`. A script
injected into a message therefore cannot read the key or call OpenRouter on your behalf.

**Limitations**

- Anything that runs in the tab can read the key (browser extensions, other same-origin pages).
  This is inherent to a client-side app.
- Cost data is what OpenRouter reports. Use `/credits` or the OpenRouter activity page for billing
  truth.
- Token counts for the context meter are estimates (~4 characters per token). Real counts come
  back in `usage` after each answer.
- No conversation history survives closing the tab; export before you close it.

## Live activity trace

While an answer streams, the assistant message shows an activity card. It is driven by real
events, not a fake animation:

- **Steps**: prepared context (message count, estimated tokens), request sent (model), waiting for
  the model, thinking, writing the answer, reading usage, and fetching the cost from
  `/generation` when the stream has none. Every step shows its real duration.
- **Thought process**: the reasoning text that reasoning models stream (`delta.reasoning` or
  `reasoning_details`), with a live cursor and character count. The app asks for reasoning
  (`reasoning: { enabled: true }`) only when the model lists `reasoning` or `include_reasoning` in
  `supported_parameters`.
- **Tools called**: any `delta.tool_calls` in the stream, with their arguments. This app sends no
  tools of its own, so the section appears only if a provider returns a tool call.
- **Sources**: web citations from stream `annotations` (for models with built-in web search).
- **Files in this request**: text files attached with the paperclip. They are inlined into the
  message as text (`--- File: name ---`), so they count toward the context window. Up to 3 files,
  32 KB each, 64 KB per message; binary files are rejected.

**Pipeline diagram**: the card also shows a 2D animated diagram in the style of the
[Transformer Explainer](https://poloclub.github.io/transformer-explainer/) (Polo Club, Georgia
Tech). Prompt words become embedding heat strips, pass through multi-head self-attention (Q, K, V)
and the MLP, and come out as answer tokens. The animation follows the live stream: dashes flow
while the block works, the newest attention row pulses, and the output pane fills with the real
answer text. The words, token counts, cost and the temperature/top-p values are real. The blocks
and colour strips are a diagram — this app does not get the model's own attention or embedding
values.

## Export

The download button in the header exports the active conversation:

- **JSON**: the full record — roles, models, usage, per-message cost, generation IDs.
- **Markdown**: a plain note that any markdown editor can open.
- **Obsidian note**: a `.md` file made for Obsidian. It has YAML frontmatter (`title`, `created`,
  `exported`, `messages`, `models`, `session_cost_usd`, and the tags `openrouter` and
  `openrouter-chat`), a summary line, and a collapsed `Usage` callout under each answer. Code
  blocks stay as normal markdown, so they keep highlighting in Obsidian.
- **Open note in Obsidian**: writes the note to the clipboard, then sends an `obsidian://new`
  link with the `clipboard` flag. Obsidian creates the note in its last used vault, in the folder
  set for new notes, and fills it from the clipboard. The body never travels in the link, so long
  chats open too. Needs Obsidian on the same computer.
- **Download note for Obsidian**: the same note as a `.md` file, for a vault on another machine.
  It is also the fallback when the browser blocks the clipboard and the note is longer than an
  8,000-character link.
- **Export all chats for Obsidian**: one `.md` file with every conversation in the session, each
  chat as its own `##` section. It has one frontmatter block at the top.
- **Copy as Markdown**: puts the plain markdown on the clipboard.

For a downloaded note, drop the file into a folder inside your vault. Obsidian indexes it
automatically. The tags let you filter the notes, and the session cost stays readable in the
frontmatter. Exports contain message text and metadata only — never the API key.

## Deploy as a static site

`npm run build` produces a fully static `dist/`.

- **Netlify**: publish directory `dist`, build command `npm run build`.
- **Vercel**: framework "Vite", output `dist`.
- **Cloudflare Pages**: build `npm run build`, output `dist`.
- **GitHub Pages**: build, then publish `dist`. Set `base: '/<repo>/'` in `vite.config.ts` if the
  site is not served from the domain root.

The app uses no routing, so no SPA rewrite rules are needed. HTTPS is required in practice: the
clipboard API and some browsers need a secure context, and you should never send a key over plain
HTTP.

## OpenRouter endpoints used

| Endpoint | Purpose | Notes |
| - | - | - |
| `GET /api/v1/key` | validate key, label, usage, `limit`, `limit_remaining`, `is_free_tier` | 401 on a bad key |
| `GET /api/v1/credits` | account `total_credits` / `total_usage` | needs an account/management key; 403 is handled by hiding the section and showing a hint |
| `GET /api/v1/models/user` | models available to this key (guardrails, provider prefs) | falls back to `GET /api/v1/models` |
| `POST /api/v1/chat/completions` | streaming chat (`stream: true`) | send `X-Title: OpenRouter Chat` and `HTTP-Referer: <origin>` |
| `GET /api/v1/generation?id=<generation_id>` | authoritative cost when the stream has none | retried briefly because stats lag |

Assumptions and things that moved (checked December 2026):

- **`usage: { include: true }` is deprecated** and has no effect. Chat Completions now always
  returns `usage` (including `cost`) in a final stream chunk before `[DONE]`. The app still sends
  the option for older deployments and reads usage from every chunk.
- The final usage chunk has **one choice with an empty `delta`** that repeats `finish_reason`
  (OpenRouter deviates from the OpenAI spec here). The parser treats it as accounting data, not as
  a second answer.
- `GET /credits` requires a **management key** for most accounts; ordinary keys get 403. The app
  shows the key limit instead and explains why credits are hidden.
- `/generation` returns `data.total_cost`; if the record is not ready yet the app retries a few
  times and then shows "cost pending" instead of failing.
- Cost values are USD credits. Prices in `/models` are USD **per token**, so the UI multiplies by
  1,000,000.
- Free models (`:free` suffix or zero price) share account rate limits; 429 responses are retried
  with `Retry-After` when present.

If OpenRouter changes a field, the types in `src/api/types.ts` are the place to update.
