# Hea Browser

A fast, modern, **service-workerless proxy web browser** built to run **completely free on a Chromebook without Linux**.

---

## Proxy vs. Service-Workerless: Decision Analysis

When building a web browser that runs inside ChromeOS with **no Linux and zero budget**, there are three realistic architectures:

| Criterion | Service-Workerless Proxy *(Hea — Chosen)* | Service-Worker Proxy *(UV / Scramjet style)* | Pure Client *(Plain iframe / CORS proxy)* |
|---|---|---|---|
| Bypasses `X-Frame-Options` & CSP | **Yes** — stripped at proxy server | Yes — via Bare/Wisp server | **No** — blocked on ~90% of sites |
| Works without Service Workers | **Yes** — `0` SWs registered | **No** — fails if SWs are blocked | Yes |
| Works in Incognito / Guest ChromeOS | **Yes** — zero persistent SW state | Often flaky or restricted | Limited |
| Free Vercel Hobby Hosting | **Yes** — stateless HTTP functions | **No** — Bare/Wisp usually needs WS server | Yes (static only) |
| Instant First Load (No Reload Bug) | **Yes** — no SW install handshake | Needs SW install/claim cycle | Yes |
| Complex JS SPAs / WebSockets | Moderate via shim (no WS on serverless) | **Best** deep JS interception | **No** — CORS breaks APIs |
| GET/POST Forms, Cookies & Downloads | **Yes** — rewritten + scoped cookie jar | Yes | **No** |
| Server-Side Ad & Tracker Blocking | **Yes** — lighter on low-RAM Chromebooks | Client-side overhead | **No** |

### Why Service-Workerless Rewriting Proxy Won
1. **Zero Service Worker restrictions:** Managed school/work Chromebooks and Incognito/Guest windows often restrict or clear Service Workers. Hea registers **zero** Service Workers anywhere in the repo.
2. **Free serverless hosting:** Because it is pure HTTP + serverless functions (`vercel.json` + `api/*.js`), it deploys free to **Vercel Hobby** (or **Render Free**) with zero credit card and zero Linux required on the Chromebook.
3. **Instant first load & full header control:** Every page arrives already rewritten with framing/CSP headers stripped, SRI removed, ads dropped, and the runtime shim injected synchronously before site scripts run.

### Honest Trade-Offs (Cons)
- **No persistent WebSockets on Vercel Free:** Stateless serverless functions don't hold open WS upgrades.
- **Serverless payload/timeout caps:** Vercel Hobby limits single response bodies (~4.5 MB), so large HD video streams won't pass through free serverless functions.
- **Anti-bot / DRM sites:** Cloudflare Turnstile, strict Google OAuth, and Widevine DRM can still block proxy server IPs.
- **Single-origin threat model:** Although Hea isolates `localStorage`, `sessionStorage`, and cookies per target host, **never enter banking or primary account passwords into any web proxy**.

---

## Features Built Into Hea Browser

- **Multi-Tab Browser Shell:** Drag-to-reorder tabs, pin/unpin, duplicate, middle-click close, reopen closed tab (`Ctrl+Shift+T`), Split View (two tabs side-by-side!), Focus Mode (hide chrome for maximum Chromebook screen space).
- **3 Rendering Modes per Tab:**
  - **Proxy:** Service-workerless HTML/CSS/ES-module rewriting (`cheerio` + CSS rewriter + `es-module-lexer`) + synchronous runtime shim (`fetch`, `XHR`, `sendBeacon`, `EventSource`, `Worker`, `history.pushState`, `window.open`, GET/POST form preservation, virtualized `document.cookie` / `localStorage`, `MutationObserver`) + smart server-side `Referer` fallback.
  - **Reader Mode:** Server-side `@mozilla/readability` + `linkedom` + strict allowlist XSS sanitizer with Paper / Sepia / Slate themes, Serif / Sans / Mono fonts, and reading time estimate.
  - **Direct Frame:** Loads framing-friendly sites natively with zero proxy bandwidth.
- **Smart Omnibox & Quick Bangs:** URLs, bare domains, internal pages (`about:newtab`, `about:architecture`, `about:settings`, `about:history`, `about:bookmarks`), search engine switcher (DuckDuckGo Lite recommended), and quick bangs (`@ddg`, `@wiki`, `@gh`, `@hn`, `@mdn`, `@npm`, `@rd`).
- **Built-in Ad & Tracker Blocker:** Strips ad/analytics scripts and iframes server-side + client-side, displaying live blocked counts per tab.
- **Private Tabs & Scoped Cookies:** Private tabs never record history and use a separate cookie jar namespace (`__pxp__` vs `__pxn__`).
- **Privacy & Chromebook Utilities:** Optional URL encoding (`XOR` / `Base64URL` / `Plain`), Tab Disguise/Cloak presets, optional Panic Hotkey, Zoom controls, Find in Page (`Ctrl+F`), Profile JSON Export/Import, Light/Dark/System themes, and an interactive **Proxy Inspector Drawer**.
- **Built-in Security:** SSRF guard blocking loopback/private/link-local/metadata IPs (with DNS resolution check), strict Reader Mode HTML allowlist sanitization, and zero Service Workers.

### Chromebook-Safe Keyboard Shortcuts
| Shortcut | Action |
|---|---|
| `Alt + T` | New tab |
| `Alt + W` | Close tab |
| `Ctrl + Shift + T` | Reopen closed tab |
| `Ctrl + K` or `Alt + L` | Focus address bar |
| `Alt + Left` / `Alt + Right` | Back / Forward |
| `Ctrl + F` | Find in page |
| `Ctrl + Shift + B` | Toggle bookmark bar |

---

## Run Completely Free on a Chromebook (Zero Linux)

### Option 1: Vercel Hobby (Recommended — ~1 minute)
1. Open [vercel.com](https://vercel.com) in Chrome on your Chromebook and sign in with GitHub.
2. Click **Add New Project** → select this repository.
3. Keep defaults and click **Deploy** (`vercel.json` and `/api/*.js` are pre-configured!).
4. Open your free `https://*.vercel.app` link in Chrome. Optionally install it via Chrome's **Install app** button (manifest included, zero Service Workers!).

### Option 2: Render Free Web Service (Stateful Node.js)
1. Open [render.com](https://render.com) → **New Web Service** → connect this GitHub repo.
2. Build Command: `npm install && npm run build`
3. Start Command: `npm start`
4. Open your free `https://*.onrender.com` URL.

---

## Local Development & Verification

```bash
npm install
npm run build      # Build React/Vite frontend into dist/
npm start          # Run unified Express + Proxy server on http://0.0.0.0:3000
npm run typecheck  # TypeScript check
npm test           # Run all 17 unit + live integration tests
```
