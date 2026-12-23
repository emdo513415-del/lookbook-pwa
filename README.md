# FORME — Editorial Lookbook

A responsive, local-first editorial shopping magazine built with React, TypeScript, Vite, Tailwind CSS, Dexie, and `vite-plugin-pwa`. The app is designed for iPad touch/Pencil and desktop mouse/keyboard, and keeps the catalog available offline after the first visit.

## Run locally

Use Node.js 20.19+ or 22.13+:

```sh
npm install
npm run dev
```

```sh
npm run build
npm run preview
npm run lint
```

## Deploy to GitHub Pages

The GitHub Actions workflow at `.github/workflows/deploy.yml` builds the app with the repository subpath as Vite's base URL, then deploys the `dist/` artifact. Make the repository public to use GitHub Pages on the free plan, then set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Each push to `main` and each manual workflow run publishes the site at `https://OWNER.github.io/REPOSITORY/` over HTTPS.

## Project map

- `src/types/` — department enum, catalog, brand, article, settings, and Notion property types
- `src/db/` — Dexie / IndexedDB schema and settings access
- `src/context/` — shared catalog, settings, spread, and gesture state
- `src/services/` — Notion API and property mapper, GDELT article discovery, AI adapters/recommendations, markup recognizer
- `src/data/` — editorial spread copy and the development-only sample seeder
- `src/components/` — weekly home feed, spread, product, TOC, brand, settings, import, Q&A, and inspection views
- `vite.config.ts` — PWA manifest, share target, service worker, and runtime caches

## Local-first data

Catalog products, hidden feature counts and resurfacing dates, the current week's selection, brand visit priority, editorial articles, settings, Notion page links, and recommendation history are stored in the browser's IndexedDB database `forme-lookbook`. The Notion and optional AI credentials are stored in that same browser database; IndexedDB is not encrypted. Avoid saving shared secrets on a shared device.

The home page selects at most 20 unique products for each UTC Monday-to-Sunday week. New products are eligible immediately; previously featured products become eligible again after a per-item randomized 15–30-day interval. The selected set survives reloads for that week. Browsing spreads and brand pages remains separate from the weekly feed.

The development build offers **Load development sample catalog** when the catalog is empty and **Remove sample catalog preview** after seeded records are present. Removal targets only the seeder's fixed sample IDs, preserves other catalog data, and removes local references; it does not delete copies already synced to Notion. The sample seeder is dynamically imported and guarded by `import.meta.env.DEV`; these controls are not included in production builds.

## Notion

Open Settings to enter a Notion integration key and either an existing database ID or a parent page ID. Share the database or parent page with the integration. If the database ID is blank, the first sync searches that parent page for a database named `FORME Lookbook`; if it cannot find one, it creates the database with the required schema:

`Name` (title), `Brand` (rich text), `Department` (select), `Image URL` (URL), `Price` (number), `Tags` (multi-select), `Status` (select or status), `Added Date` (date), `Notes/Specs` (rich text), and `URL` (URL). Sync reads the connected database schema and sends the matching Notion property type.

When credentials and a database or parent page are configured, sync runs automatically when the app opens, reconnects online, or returns to the foreground after a minute; the toolbar button also starts a manual sync. Local products missing from Notion are created during sync, while items removed from the connected Notion database are removed locally on the next sync. Deleting an item or confirming **Dislike & delete** in its popup also archives its linked Notion page, removing it from the active database. Use a private, trusted HTTPS reverse proxy for deployments where Notion blocks browser CORS or where credentials must not be sent from a browser. Configure its base URL as `VITE_NOTION_PROXY_URL` (the client appends `/v1` and forwards the user's key in the `Authorization` header). The proxy should restrict origins, methods, paths, and request sizes, and must not log authorization headers. Do not put an integration key in a `VITE_*` environment variable or in source control.

Sync pulls the connected database first, then pushes local records. Mapped records compare the locally changed time with Notion's last-edited time; the newer side wins before the resolved record is pushed. New local products are matched to an existing Notion record by URL when possible, and otherwise created. Department options must match the app's department values. A native Notion Status property must have options `neutral`, `liked`, `disliked`, and `shortlisted` (case-insensitive); otherwise sync reports which options need to be added. Changing it to a Select property is also supported.

## AI and editorial imports

Page Q&A, alternatives, and article summaries use deterministic local fallbacks when no model is configured. Settings accept an OpenAI-compatible chat-completions endpoint (for example a local Ollama `/v1/chat/completions` URL), model name, and optional key. The exported `registerLocalAIProvider` hook in `src/services/aiService.ts` can connect a browser-side WebLLM runtime without coupling the catalog to a model SDK. Model-backed Q&A is instructed to use the current spread context only; local fallback answers are derived from that context.

The Web Share Target accepts a shared title, text, and URL from compatible installed browsers and opens the importer with that context. Social apps differ in what they share; some send only a caption, and some send only a link. The importer keeps shared caption text in Notes so it is available even when the source provides no product metadata. iOS/iPadOS Safari does not currently expose installed PWAs as Web Share Targets, so use Add Link and paste the copied link there.

For products, entering a valid source URL automatically looks up public HTML metadata (Open Graph, product meta tags, and Schema.org Product JSON-LD), then generates a short description from page text. A configured AI endpoint receives the extracted page text; without one, a local 40-word excerpt is used. Descriptions are capped at 50 words. Prices are stored in USD. Foreign prices are converted using the latest published Frankfurter reference rate and displayed beside their original amount and currency; if a rate is unavailable, enter the USD amount manually. A missing image URL must also be entered manually before saving. Many retailers and social networks block browser cross-origin reads; configure a private trusted HTTPS metadata endpoint with `VITE_PRODUCT_METADATA_PROXY_URL` to support those sources. The endpoint accepts `POST {"url":"https://…"}` and returns JSON with optional `title`, `brand`, `imageURL`, `price`, `priceCurrency`, `description`, `pageText`, and `tags` fields. Restrict its egress to public HTTP(S) hosts, block private/reserved IP ranges and redirects into them, enforce response/time limits, and do not log shared URLs. Metadata availability depends on what the source publishes; always review autofilled details before saving.

Related coverage is searched through the public GDELT news API for up to four brand/item names visible on the current page. Search terms are sent to GDELT; results are cached in memory for 30 minutes and are not saved to IndexedDB. GDELT blocks direct browser requests, so the repository includes a Cloudflare Worker proxy in `cloudflare/gdelt-proxy`. Deploy it with `cd cloudflare/gdelt-proxy && npx wrangler login && npx wrangler deploy`. The Pages workflow now defaults to `https://lookbook-gdelt-proxy.emdo513415.workers.dev/api/gdelt`; override that with the GitHub Actions repository variable `VITE_GDELT_PROXY_URL` if the Worker URL changes. For local builds, set `VITE_GDELT_PROXY_URL` to the endpoint plus `/api/gdelt`. Edit `LOOKBOOK_ORIGINS` in `wrangler.toml` to the exact app origin(s) you use. The proxy forwards only the fixed GDELT Doc API, validates query shape, limits requests, and does not log searches. Opening a result loads only publisher metadata for a short preview (up to 45 words) and links to the original article; full article text stays on its publisher's site. Publisher previews may require the trusted metadata proxy described above.

Click or tap a product card to open its item popup. Edit all product details there, and toggle like, save, or dislike before saving. Dislikes lower recommendations for matching brands and tags. Previously saved article spreads remain editable, while new editorial coverage is discovered from the products shown on each page.

## PWA behavior

The app precaches its built interface, uses a standalone display mode with iPadOS/macOS metadata and PNG app icons, and caches editorial images and web fonts after first use. The Web Share Target opens the Add Link form from compatible browsers. Share target, install prompts, and background service workers require HTTPS (except localhost); IndexedDB and offline caching are browser/device-local.
