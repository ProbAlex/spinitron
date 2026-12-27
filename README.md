<p align="center">
  <img src="client/public/icons/icon-192.png" alt="Spinitron emblem" width="112" height="112" />
</p>

<h1 align="center">Spinitron</h1>

<p align="center">
  A self-hostable web app for inconsequential decisions: customizable spinning wheels with recursive sub-wheel probability normalization and a 3D metallic coin flipper. No money, no betting, no point system.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-c72034.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/PWA-iOS%20%26%20Android-1d64d8.svg" alt="PWA Ready" />
  <img src="https://img.shields.io/badge/Docker-PostgreSQL%2017-148f6c.svg" alt="Docker & PostgreSQL 17" />
</p>

---

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/desktop-wheel-fire-red.png" alt="Spinitron desktop wheel in Fire Red theme with Grand Roulette skin" /></td>
    <td><img src="docs/screenshots/desktop-wheel-mint-marquee.png" alt="Spinitron desktop wheel in Mint Green theme with Marquee Vegas skin" /></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/desktop-wheel-magic-blue-neon.png" alt="Spinitron desktop wheel in Magic Blue theme with Cyber Neon skin" /></td>
    <td><img src="docs/screenshots/desktop-wheel-porcelain-light.png" alt="Spinitron desktop wheel in Porcelain Ivory light theme with Porcelain and Brass skin" /></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/desktop-coin-flipper.png" alt="Spinitron 3D metallic coin flipper" /></td>
    <td><img src="docs/screenshots/desktop-library.png" alt="Spinitron wheel library with weighted mini-wheel previews" /></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-wheel-fire-red.png" alt="Spinitron mobile wheel stage" width="240" />
  <img src="docs/screenshots/mobile-options-sheet.png" alt="Spinitron mobile options bottom sheet" width="240" />
  <img src="docs/screenshots/mobile-coin-earth-yellow.png" alt="Spinitron mobile coin flipper in Earth Yellow theme" width="240" />
</p>

## Features

- **Spinning wheels with linked sub-wheels:** Save unlimited wheels and link any slice to another wheel (or create and link a new sub-wheel inline). When a spin lands on a linked category, Spinitron cascades into that sub-wheel with a clickable breadcrumb trail until a final leaf decision is reached.
- **Recursive auto-normalization and custom weights:** Auto-normalize weights every category by the total enabled options inside it, including nested sub-wheels at any depth. Normal leaf options mixed alongside category slices weigh as `1`, so every final outcome has the exact same compound probability. Switch any wheel to Custom Weights to edit numeric weights manually, view live percentages on every slice, and inspect end-to-end probabilities in the Outcome Odds drawer.
- **3D coin flipper:** Flip a fair 50/50 Yes/No coin by tapping, pressing `Space`, or flicking upward on touchscreens. Includes five finishes (`Royal Mint`, `Parlor Chip`, `Arcade Token`, `Heirloom Brass`, `Silver Prism`), custom two-sided labels, procedural Web Audio metallic feedback, and a neutral recent-flip list.
- **Six wheel skins:** `Grand Roulette`, `Marquee Vegas`, `Cyber Neon`, `Celestial Astrolabe`, `Porcelain & Brass`, and `Vinyl Turntable`, rendered on an offscreen-cached High-DPI Canvas with damped spring flapper physics and skin-matched mechanical clicks.
- **Ten coherent themes and color customization:** `Fire Red`, `Magic Blue`, `Mint Green`, `Calm Purple`, `Earth Yellow`, `Rose Quartz`, `Sunset Orange`, `Arctic Teal`, `Obsidian Mono`, and `Porcelain Ivory` (light mode), paired with six slice palette presets and per-slice hex color pickers.
- **Wheel of Names import and config backup:** Import saved wheels from Wheel of Names via an API v3 key (used once in memory and never stored), pasted share URLs (`wheelofnames.com/xxx-xxx` or `/view?entries=...`), or `.wheel`, `.json`, `.csv`, and `.txt` files. Export full backups (`.spinitron.json`) or single wheels with their linked sub-wheels.
- **Multi-user public hosting and guest mode:** Visitors can start spinning immediately with offline IndexedDB storage. Optional username/password accounts sync wheels across phone, iPad, and desktop via PostgreSQL 17 and enable public read-only share links (`/s/<slug>`).
- **Installable PWA:** Works offline and adds cleanly to iOS and Android Home Screens with standalone layout, safe-area inset handling, and flat three-destination navigation (`Spin`, `Coin`, `Library`) with no nested tab bars.

## How recursive probability normalization works

Suppose a root wheel called **What's for Dinner?** contains:

- **Asian Food** (linked sub-wheel with 3 direct items plus a linked **Thai Spots** sub-wheel of 3 items = `6` total enabled leaves)
- **Italian & Pizza** (linked sub-wheel with `3` items)
- **Quick Bites** (linked sub-wheel with `2` items)
- **Cook at Home** (normal single item = `1` leaf)

Under Auto-Normalize:

1. **Asian Food** gets weight `6/12` (`50%`). Landing on it spins Asian Food, where each direct item has `1/6` (`16.7%`) and **Thai Spots** has `3/6` (`50%`), and each spot inside Thai Spots has `1/3` (`33.3%`).
2. Compound odds for any Thai spot: `(6/12) * (3/6) * (1/3) = 1/12` (`8.33%`).
3. Compound odds for **Cook at Home**: `1/12` (`8.33%`).

Every reachable final choice across the entire tree has an identical `8.33%` chance. Cycles are blocked when linking in the editor and guarded defensively during evaluation if present in an imported file. Random selection and list shuffling use `crypto.getRandomValues` with rejection sampling.

## Docker deployment

Spinitron runs as a hardened non-root Node container paired with PostgreSQL 17.

1. Copy the example environment file and set a strong database password:

   ```bash
   cp .env.example .env
   ```

2. Point `SPINITRON_DB_HOST_DIR` in `.env` to the host directory where PostgreSQL data should be stored (for example `/srv/media/spinitron/postgres` or a local volume directory).

3. Start the stack:

   ```bash
   docker compose up -d --build
   ```

4. Open `http://<server-ip>:8777` (or route a reverse proxy / Cloudflare Tunnel to port `8777`). Check health at `GET /api/health`.

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `POSTGRES_DB` | No | PostgreSQL database name (default: `spinitron`) |
| `POSTGRES_USER` | No | PostgreSQL user (default: `spinitron`) |
| `POSTGRES_PASSWORD` | Yes | Strong database password |
| `SPINITRON_DB_HOST_DIR` | No | Host directory mounted to `/var/lib/postgresql/data` |
| `BIND_HOST` | No | Host interface for port `8777` (default: `0.0.0.0`) |
| `ALLOWED_ORIGINS` | No | Optional comma-separated list of allowed origins for CSRF validation when serving across multiple domains |

## Add to Home Screen (iOS and Android)

- **iOS (Safari):** Open Spinitron in Safari, tap the **Share** button, choose **Add to Home Screen**, and tap **Add**.
- **Android (Chrome):** Open the browser menu (or the install prompt inside **Studio**) and tap **Install app** or **Add to Home screen**.

## Importing from Wheel of Names

Open **Import & Export** from the header or Library view:

1. **Full profile via API key:** Generate a personal key at `wheelofnames.com/api-doc`, paste it into the API key field, select the wheels to import, and click **Import Selected**. The key is sent in memory for the single request and is never saved or logged.
2. **Share links:** Paste one or more `wheelofnames.com/xxx-xxx` or `wheelofnames.com/view?entries=...` links (one per line).
3. **Files or plain text:** Drop `.wheel`, `.json`, `.csv`, `.txt`, or `.spinitron.json` files, or paste raw lines directly (`Option`, `Option, 3`, or `Option x3`).

## Local development

Requirements: Node 22+ and PostgreSQL 17 (optional for frontend-only guest mode, required for accounts and share links).

```bash
npm install
npm run dev
```

Useful scripts:

```bash
npm run typecheck   # Strict TypeScript check across client and server
npm test            # Unit tests (recursive math, WCAG contrast, auth crypto, SSRF, CSRF, schemas)
npm run build       # Production client bundle + PWA service worker + server build
npm run test:e2e    # Playwright end-to-end suite (desktop, iPad, mobile)
```

## License

MIT License. Commercial use, modification, distribution, and private use are permitted. See [LICENSE](LICENSE).
