import fs from "node:fs";

const data = JSON.parse(fs.readFileSync("public/verses.json", "utf8"));
const verses = data.verses;
const themes = new Set(verses.map((v) => v.theme));
const translations = Object.keys(data.translations ?? {});
const spanishRefs = verses.filter((v) => typeof v.referenceEs === "string" && v.referenceEs).length;
const perTranslation = translations
	.map((key) => {
		const n = verses.filter((v) => typeof v.text?.[key] === "string" && v.text[key]).length;
		return `  ${key}: ${n}/${verses.length}`;
	})
	.join("\n");

console.log(`Actual verse count: ${verses.length}
Distinct references: ${new Set(verses.map((v) => v.reference)).size}

Verses with text per translation:
${perTranslation}

Verses with a Spanish reference (referenceEs): ${spanishRefs}/${verses.length}

Unique themes:
${[...themes].sort().join("\n")}

Total unique themes: ${themes.size}`);
