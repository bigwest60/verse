// HTML for a verse's share page (dist/v/<id>/index.html, and the Spanish
// dist/es/v/<id>/index.html), plus the sitemap and the home page's tags.
import {
	EDITIONS,
	escapeXml,
	SITE_URL,
	verseImageUrl,
	verseUrl,
} from "./site.js";

// &#39; rather than &apos;: older HTML scrapers do not know the latter.
const esc = (s) => escapeXml(s).replaceAll("&apos;", "&#39;");

/** Meta description: the verse text, then its reference. Link previews clip long ones. */
export const verseDescription = ({ text, reference }, abbr) =>
	`${text} — ${reference} (${abbr})`;

// Where each edition's pages differ. `up` leads from the page to the app.
const PAGE = {
	en: {
		up: "../../",
		ogLocaleAlternate: EDITIONS.es.ogLocale,
		open: `Open this verse in ${EDITIONS.en.brand}`,
		noscript: "JavaScript is off: use the link above to open the app.",
	},
	es: {
		up: "../../../",
		ogLocaleAlternate: EDITIONS.en.ogLocale,
		open: `Abrir este versículo en ${EDITIONS.es.brand}`,
		noscript:
			"JavaScript está desactivado: usa el enlace de arriba para abrir la app.",
	},
};

/** The pages a verse exists as, by language; "x-default" is the English one. */
const alternates = (id) => [
	["en", verseUrl(id, "en")],
	["es", verseUrl(id, "es")],
	["x-default", verseUrl(id, "en")],
];

/** The page's own redirect into the app, as a script body. */
function redirectScript(id, lang) {
	const { up } = PAGE[lang];
	if (lang === "en") {
		return `  var t = new URLSearchParams(location.search).get("t");
  location.replace("${up}?v=${id}" + (t ? "&t=" + encodeURIComponent(t) : "") + location.hash);`;
	}
	// Spanish: the page's translation and interface, both for that visit only.
	const { translation } = EDITIONS[lang];
	return `  var t = new URLSearchParams(location.search).get("t") || "${translation}";
  location.replace("${up}?v=${id}&t=" + encodeURIComponent(t) + "&lang=${lang}" + location.hash);`;
}

/**
 * A tiny page for crawlers (title, description, canonical, og:/twitter: tags,
 * preview image) that sends people to the app on that verse. The app lives
 * above it, so every URL here is relative except the absolute ones crawlers need.
 * `?t=` is passed through, and so is the #hash.
 * @param {{ id: string, reference: string, text: string }} verse in `lang`
 * @param {string} abbr
 * @param {"en" | "es"} [lang]
 */
export function renderVersePage(verse, abbr, lang = "en") {
	const { id, reference, text } = verse;
	const { brand, translation, ogLocale } = EDITIONS[lang];
	const { up, ogLocaleAlternate, open, noscript } = PAGE[lang];
	const title = `${reference} · ${brand}`;
	const description = verseDescription(verse, abbr);
	const url = verseUrl(id, lang);
	const image = verseImageUrl(id, lang);
	const imageAlt = `${reference} (${abbr}) — ${text}`;
	const target =
		lang === "en"
			? `${up}?v=${id}`
			: `${up}?v=${id}&t=${translation}&lang=${lang}`;
	// The English page says nothing about og:locale (en_US is the default).
	const locale =
		lang === "en"
			? ""
			: `<meta property="og:locale" content="${ogLocale}">
<meta property="og:locale:alternate" content="${ogLocaleAlternate}">
`;
	const hreflang = alternates(id)
		.map(
			([code, href]) =>
				`<link rel="alternate" hreflang="${code}" href="${esc(href)}">`,
		)
		.join("\n");
	return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
${hreflang}
<link rel="icon" type="image/png" sizes="192x192" href="${up}icon-192.png">
<meta name="theme-color" content="#4a5568">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(brand)}">
${locale}<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="twitter:image:alt" content="${esc(imageAlt)}">
<script>
(function () {
${redirectScript(id, lang)}
})();
</script>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;font-family:Georgia,"Times New Roman",serif;background:#f7fafc;color:#1a202c}
main{max-width:34rem}
blockquote{margin:0 0 1rem;font-size:1.35rem;line-height:1.5}
p{margin:.25rem 0}
a{color:#2b6cb0}
@media (prefers-color-scheme:dark){body{background:#1a202c;color:#f7fafc}a{color:#90cdf4}}
</style>
</head>
<body>
<main>
<blockquote>${esc(text)}</blockquote>
<p><strong>${esc(reference)}</strong> · ${esc(abbr)}</p>
<p><a href="${esc(target)}">${esc(open)}</a></p>
<noscript><p>${esc(noscript)}</p></noscript>
</main>
</body>
</html>
`;
}

/**
 * Sitemap with the site's own pages (from public/sitemap.xml) plus every verse
 * page in both languages, each naming its alternates.
 */
export function renderSitemap(baseSitemapXml, verses) {
	const entries = verses
		.flatMap((v) => {
			const links = alternates(v.id)
				.map(
					([code, href]) =>
						`    <xhtml:link rel="alternate" hreflang="${code}" href="${esc(href)}"/>\n`,
				)
				.join("");
			return Object.keys(EDITIONS).map(
				(lang) =>
					`  <url>\n    <loc>${esc(verseUrl(v.id, lang))}</loc>\n    <priority>0.4</priority>\n${links}  </url>\n`,
			);
		})
		.join("");
	if (!baseSitemapXml.includes("</urlset>")) {
		throw new Error("public/sitemap.xml has no </urlset>");
	}
	return baseSitemapXml
		.replace(/<urlset\b/, '<urlset xmlns:xhtml="http://www.w3.org/1999/xhtml"')
		.replace("</urlset>", () => `${entries}</urlset>`);
}

/**
 * Point the home page's og:/twitter: title, description and image at `verse`.
 * Throws if the template no longer has the expected tags, so the caller can fall
 * back to the generic ones.
 */
export function personalizeHomeHtml(html, verse, abbr) {
	const title = `Today's verse: ${verse.reference} · Daily Verse`;
	const description = verseDescription(verse, abbr);
	const image = verseImageUrl(verse.id);
	const alt = `${verse.reference} (${abbr}) — ${verse.text}`;
	const generic = `${SITE_URL}og-image.png`;
	let out = html;
	const set = (attr, name, value) => {
		const re = new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`);
		if (!re.test(out))
			throw new Error(`index.html has no <meta ${attr}="${name}">`);
		out = out.replace(re, (_m, a, b) => `${a}${esc(value)}${b}`);
	};
	for (const [attr, prefix] of [
		["property", "og"],
		["property", "twitter"],
	]) {
		set(attr, `${prefix}:title`, title);
		set(attr, `${prefix}:description`, description);
		set(attr, `${prefix}:image`, image);
		set(attr, `${prefix}:image:alt`, alt);
	}
	if (!html.includes(generic)) throw new Error("index.html lost its og:image");
	return out;
}
