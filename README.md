# Verse — Bible Verse Website

A simple, elegant website that displays random Bible verses with themed background images. Live at [bigwest60.github.io/verse](https://bigwest60.github.io/verse/).

## Features

- Random Bible verse display with theme-based backgrounds
- Dark/light mode (auto-detects system preference, toggle with keyboard or button)
- Dual-layer background crossfade with responsive WebP/JPG images
- Mobile-responsive design
- Keyboard shortcuts: `Space` (new verse), `T` (toggle theme), `S` (share), `H`/`?` (help)
- Static site generation for deployment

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
| `keepalive.yml` | Mondays 04:23, manual | Keeps GitHub from disabling the scheduled workflows |

GitHub can start scheduled runs late, especially when it is busy.

### Keepalive

In a public repository, GitHub [disables scheduled workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) after 60 days with no repository activity. When the last commit on `main` is at least 45 days old, `keepalive.yml` writes the current time to `.github/keepalive`, commits it as `github-actions[bot]` and pushes. In an actively developed repository it commits nothing. The push does not start a deploy; the next daily build picks it up.

GitHub does not document exactly what counts as activity. It also does not document that re-enabling a workflow through the API resets the 60-day count, so the keepalive uses a commit instead. If `main` gets a branch protection rule that blocks this push, the run fails: allow the push or remove the workflow.

### Health check

`health.yml` checks the home page's `og:title`, the newest item in `feed.xml`, today's preview image, `verses.json` and `sw.js`. Run it by hand at any time, or locally:

```bash
npm run check:live
npm run check:live -- --base http://localhost:8000/verse/ --date 2026-12-11
```

Between 00:00 UTC and that day's build, the site still shows the previous verse, so the check fails. If it fails later in the day, look at the latest `deploy.yml` run and re-run it (**Actions → Deploy to GitHub Pages → Run workflow**).

### Re-enabling a disabled workflow

In the repository, open **Actions**, pick the workflow in the sidebar and click **Enable workflow**. Or use the GitHub CLI:

```bash
gh workflow enable deploy.yml
gh workflow enable health.yml
gh workflow enable keepalive.yml
```

The health check cannot report anything while it is disabled itself, so after a long quiet period check all three.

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
