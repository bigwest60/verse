# Verse — Bible Verse Website

A simple, elegant website that displays a daily Bible verse with themed background images, plus random verses on demand. Live at [bigwest60.github.io/verse](https://bigwest60.github.io/verse/).

## Features

- **Daily verse** — 365 themed verses, one per day, plus a random verse on demand
- **Multiple translations** — WEB, KJV, BSB, ASV and NIV in English, Reina-Valera 1909 in Spanish; compare translations side by side with a diff view
- **English & Spanish interface** — full i18n, including a Spanish help page and feeds
- **Themed backgrounds** — dual-layer crossfade with responsive WebP/JPG images per theme
- **Dark/light mode** — auto-detects system preference, toggle with `T` or the button
- **Library** — favorites, history and full-text search, with export/import
- **Memorize mode** — type-a-verse practice with hints, word marking and accent-insensitive checking
- **Read aloud** — speech-synthesis playback of the verse
- **Share** — native share, or download the verse as an image
- **Embeddable widget** — drop a verse into any page via `embed.html`
- **Reading settings** — font size, font family and line spacing
- **Installable PWA** — offline support via a service worker; add to your home screen
- **Feeds & calendar** — RSS feed and `.ics` calendar subscription for the daily verse (English and Spanish)
- **Keyboard shortcuts** — `Space` (new verse), `T` (toggle theme), `S` (share), `H`/`?` (help)
- **Accessible & SEO-friendly** — screen-reader labels, semantic markup, sitemap, robots.txt and a social preview image

## Project Structure

```text
verse/
├── dist/                    # Static site output (generated)
│   └── images/              # Processed responsive images
├── files/                   # Source data files
│   └── whole_bible_niv1984.pdf
├── public/                  # Static assets (served directly or processed)
│   ├── index.html           # Main page template
│   ├── help.html            # Keyboard shortcuts help page
│   ├── app.js               # Frontend logic (bundled by esbuild)
│   ├── styles.css           # Base CSS (processed by PostCSS)
│   ├── verses.json          # Verse data (hand-maintained, tracked in git)
│   └── images/              # Source background images
├── scripts/                 # Build and utility scripts
│   ├── generate-static.js   # Static site generator
│   ├── hash-css.js          # CSS content hashing
│   ├── optimize-images.js   # Responsive image generation (sharp)
│   └── update-sitemap.cjs   # Sitemap lastmod updater
├── src/                     # Source code
│   └── download-images.js   # Background image downloader
├── esbuild-meta.json        # esbuild metadata (generated)
├── package.json
├── postcss.config.js
└── README.md
```

## Setup

1. **Install dependencies:**

    ```bash
    npm install
    ```

    The `prepare` script runs automatically after install, downloading and optimizing background images.

2. **Build and preview locally:**

    ```bash
    npm start
    ```

    This builds the static site into `dist/` and serves it with `serve`. Visit `http://localhost:3000` in your browser.

## Scripts

| Script | Description |
|---|---|
| `npm start` | Build the static site and serve `dist/` at http://localhost:3000 |
| `npm run build` | Build JS + CSS + optimize images + update sitemap |
| `npm run build:js` | Bundle and minify `app.js` with esbuild (content-hashed output) |
| `npm run build:css` | Process CSS with PostCSS (autoprefixer + cssnano + content hashing) |
| `npm run optimize:images` | Generate responsive WebP/JPG images at 4 breakpoints |
| `npm run build:sitemap` | Update `<lastmod>` dates in `sitemap.xml` |
| `npm run build:static` | Full build + generate static site in `dist/` |
| `npm run static` | Generate static site from current build |
| `npm run serve:static` | Serve an existing `dist/` with `serve` (port 3000) |
| `npm run og-image` | Regenerate `public/og-image.png` (social preview) |
| `npm run check:live` | Check that the live site shows today's verse (see Operations) |
| `npm run setup` | Download and optimize background images |
| `npm run clean` | Remove generated output (`dist/`, `public/images/`, hashed JS/CSS, build manifests); keeps `verses.json` |
| `npm run knip` | Dead code analysis |

## Operations

### What runs when

| Workflow | When (UTC) | What it does |
|---|---|---|
| `deploy.yml` | Push to `main`, daily 05:00, manual | Tests, builds and publishes the site, rolling the home page preview, feed and calendar over to the new verse |
| `health.yml` | Daily 07:00, manual | Fails if the live site isn't showing today's verse |

GitHub can start scheduled runs late, especially when it is busy.

### Scheduled workflows stop after 60 quiet days

In a public repository, GitHub [disables scheduled workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) after 60 days with no repository activity. This applies to both the daily deploy (`deploy.yml`) and the health check (`health.yml`), and the daily deploy does not count as activity. The home page preview, feed and calendar then stop updating, and the health check cannot warn you because it is disabled too.

There is deliberately no automated keepalive. In a quiet period, push a commit at least every 60 days: a push before the deadline restarts the count. Once a workflow has been disabled, an ordinary push does not turn it back on, so [re-enable it](#re-enabling-a-disabled-workflow).

### Health check

`health.yml` checks the home page's `og:title`, the newest item in `feed.xml`, today's preview image, `verses.json` and `sw.js`. Run it by hand at any time, or locally:

```bash
npm run check:live
npm run check:live -- --base http://localhost:8000/verse/ --date 2026-12-11
```

Between 00:00 UTC and that day's build, the site still shows the previous verse, so the check fails. If it fails later in the day, look at the latest `deploy.yml` run and re-run it (**Actions → Deploy to GitHub Pages → Run workflow**).

### Re-enabling a disabled workflow

A disabled workflow does not run for any trigger, so re-enable both. In the repository, open **Actions**, pick **Deploy to GitHub Pages** in the sidebar and click **Enable workflow**, then do the same for **Check live site**. Or use the GitHub CLI:

```bash
gh workflow enable deploy.yml
gh workflow enable health.yml
```

Then run the deploy once by hand (`gh workflow run deploy.yml`) instead of waiting for 05:00 UTC.

### Who gets failure emails

For scheduled workflows, GitHub [notifies](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs) the user who created the workflow. If someone else changes its cron line, notifications go to them; if someone disables and re-enables it, they go to whoever re-enabled it. That user must have GitHub Actions notifications turned on in their [notification settings](https://github.com/settings/notifications).

### Dependency updates

Dependabot (`.github/dependabot.yml`) checks npm packages weekly and GitHub Actions monthly. Its pull requests are tested by the CI workflow (`ci.yml`) and are never merged automatically: review and merge them by hand.

## Technology Stack

- **Hosting:** Static files on GitHub Pages (no server); Node.js ≥18 for tooling
- **Frontend:** Vanilla HTML, CSS, JavaScript (no framework)
- **Build:** esbuild (JS bundling + content hashing), PostCSS (autoprefixer + cssnano), sharp (responsive images)
- **Deployment:** Static site generation to `dist/`

## Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## License

[MIT](LICENSE) © Bill
