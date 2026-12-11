// Renders public/og-image.png (1200x630) for og:image / twitter:image.
// Run manually (`npm run og-image`) and commit the output; CI does not run it,
// so it never depends on system fonts.
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "../public/og-image.png");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2d3748"/>
      <stop offset="0.55" stop-color="#4a5568"/>
      <stop offset="1" stop-color="#718096"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.35" r="0.6">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <g font-family="Georgia, 'Times New Roman', serif" fill="#ffffff" text-anchor="middle">
    <text x="600" y="215" font-size="96" font-weight="bold">Daily Verse</text>
    <text x="600" y="275" font-size="32" fill="#e2e8f0" font-style="italic">A fresh Bible verse with a beautiful background</text>
    <rect x="540" y="325" width="120" height="3" rx="1.5" fill="#ffffff" fill-opacity="0.5"/>
    <text x="600" y="415" font-size="44" fill-opacity="0.95">“The LORD is my shepherd;</text>
    <text x="600" y="475" font-size="44" fill-opacity="0.95">I shall not want.”</text>
    <text x="600" y="540" font-size="28" fill="#cbd5e0">Psalm 23:1</text>
  </g>
</svg>`;

await sharp(Buffer.from(svg)).png().toFile(OUT);
console.log(`Wrote ${OUT}`);
