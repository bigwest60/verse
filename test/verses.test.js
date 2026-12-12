import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Validates public/verses.json (built by scripts/build-verses.mjs).
const data = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../public/verses.json"), "utf8"),
);
const verses = data.verses;

const THEMES = [
  "care", "courage", "creation", "discipleship", "evangelism", "faith", "fruit",
  "future", "guidance", "heaven", "holiness", "hope", "joy", "love", "mission",
  "newness", "peace", "prayer", "purpose", "refuge", "rest", "salvation",
  "service", "stewardship", "transformation", "trust", "unity", "wisdom",
  "worship", "strength",
];
const REQUIRED = ["web", "kjv", "bsb", "asv", "rvr"];
const REF_RE = /^((?:[1-3] )?[A-Za-z ]+?) (\d+):(\d+)(?:-(\d+))?$/;

function parse(reference) {
  const m = REF_RE.exec(reference);
  if (!m) return null;
  return { book: m[1], chapter: +m[2], start: +m[3], end: +(m[4] ?? m[3]) };
}

function slug(reference) {
  return reference.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

describe("verses.json", () => {
  it("has the 30 known themes", () => {
    expect(new Set(THEMES).size).toBe(30);
  });

  it("declares the six translations and WEB as default", () => {
    expect(Object.keys(data.translations).sort()).toEqual(["asv", "bsb", "kjv", "niv", "rvr", "web"]);
    for (const t of Object.values(data.translations)) {
      expect(typeof t.name).toBe("string");
      expect(typeof t.abbr).toBe("string");
    }
    expect(data.translations.niv.notice).toMatch(/Biblica/);
    expect(data.defaultTranslation).toBe("web");
  });

  it("tags every translation with its language", () => {
    for (const key of ["web", "kjv", "bsb", "asv", "niv"]) {
      expect(data.translations[key].lang, key).toBe("en");
    }
    expect(data.translations.rvr).toEqual({
      name: "Reina-Valera 1909",
      abbr: "RVR1909",
      notice: null,
      lang: "es",
    });
  });

  it("has exactly 365 verses", () => {
    expect(verses).toHaveLength(365);
  });

  it("has unique references and ids, and ids are slugs of the reference", () => {
    expect(new Set(verses.map((v) => v.reference)).size).toBe(365);
    expect(new Set(verses.map((v) => v.id)).size).toBe(365);
    for (const v of verses) expect(v.id).toBe(slug(v.reference));
  });

  it("has no overlapping verse ranges", () => {
    const ranges = verses.map((v) => ({ ref: v.reference, ...parse(v.reference) }));
    for (const r of ranges) expect(r.book, `unparseable reference ${r.ref}`).toBeTruthy();
    const overlaps = [];
    for (let i = 0; i < ranges.length; i++) {
      for (let j = i + 1; j < ranges.length; j++) {
        const a = ranges[i];
        const b = ranges[j];
        if (a.book === b.book && a.chapter === b.chapter && a.start <= b.end && b.start <= a.end) {
          overlaps.push(`${a.ref} / ${b.ref}`);
        }
      }
    }
    expect(overlaps).toEqual([]);
  });

  it("uses only the known themes", () => {
    const unknown = verses.filter((v) => !THEMES.includes(v.theme));
    expect(unknown.map((v) => `${v.reference}: ${v.theme}`)).toEqual([]);
  });

  it("has non-empty WEB, KJV, BSB, ASV and RVR text for every verse", () => {
    const missing = [];
    for (const v of verses) {
      for (const key of REQUIRED) {
        const t = v.text?.[key];
        if (typeof t !== "string" || t.trim() === "") missing.push(`${v.reference} (${key})`);
      }
      if ("niv" in v.text && (typeof v.text.niv !== "string" || v.text.niv.trim() === "")) {
        missing.push(`${v.reference} (niv present but empty)`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has no markup, footnote or verse-number artifacts in any text", () => {
    const bad = [];
    for (const v of verses) {
      for (const [key, t] of Object.entries(v.text)) {
        if (/[<>{}[\]¶]/.test(t)) bad.push(`${v.reference} (${key}): markup/footnote character`);
        if (/^[\s“‘"'(]*\d/.test(t)) bad.push(`${v.reference} (${key}): starts with a digit`);
        if (/\s\d{1,3}\s+[A-Za-z“‘]/.test(t)) bad.push(`${v.reference} (${key}): inline verse number?`);
        if (t !== t.trim() || /\s{2,}/.test(t)) bad.push(`${v.reference} (${key}): stray whitespace`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("has a Spanish reference for every verse, matching the English chapter and verses", () => {
    const BOOKS_ES = {
      Genesis: "Génesis", Exodus: "Éxodo", Psalm: "Salmos", Psalms: "Salmos", Proverbs: "Proverbios",
      Isaiah: "Isaías", Matthew: "Mateo", Luke: "Lucas", John: "Juan", Romans: "Romanos",
      "1 Corinthians": "1 Corintios", "2 Corinthians": "2 Corintios", Philippians: "Filipenses",
      Hebrews: "Hebreos", James: "Santiago", Revelation: "Apocalipsis",
    };
    const bad = [];
    for (const v of verses) {
      if (typeof v.referenceEs !== "string" || v.referenceEs.trim() === "") {
        bad.push(`${v.reference}: missing referenceEs`);
        continue;
      }
      const m = /^(.+?) (\d+:\d+(?:-\d+)?)$/.exec(v.referenceEs);
      if (!m) {
        bad.push(`${v.reference}: malformed referenceEs "${v.referenceEs}"`);
        continue;
      }
      const en = parse(v.reference);
      const location = `${en.chapter}:${en.start}${en.end > en.start ? `-${en.end}` : ""}`;
      if (m[2] !== location) bad.push(`${v.reference}: "${v.referenceEs}" has a different chapter/verse`);
      const expected = BOOKS_ES[en.book];
      if (expected && m[1] !== expected) bad.push(`${v.reference}: "${v.referenceEs}", expected book ${expected}`);
    }
    expect(bad).toEqual([]);
  });

  it("renders well-known Spanish references correctly", () => {
    const es = (ref) => verses.find((v) => v.reference === ref)?.referenceEs;
    expect(es("John 3:16")).toBe("Juan 3:16");
    expect(es("Psalm 23:1")).toBe("Salmos 23:1");
    expect(es("1 Corinthians 13:4-7")).toBe("1 Corintios 13:4-7");
    expect(es("Philippians 4:13")).toBe("Filipenses 4:13");
    expect(es("Romans 8:28")).toBe("Romanos 8:28");
  });

  it("keeps Spanish punctuation and accents, with no psalm superscriptions or shouted words", () => {
    const joined = verses.map((v) => v.text.rvr).join(" ");
    expect(joined).toMatch(/[áéíóúñ]/);
    expect(joined).toMatch(/¿/);
    expect(joined).toMatch(/¡/);
    expect(joined).not.toMatch(/\uFFFD|Ã|Â/); // mojibake
    const bad = [];
    for (const v of verses) {
      const t = v.text.rvr;
      // chapter-opening words are printed in capitals in the source: sentence-cased here
      const shouted = t.match(/(?<![\p{L}])\p{Lu}{2,}(?![\p{L}])/gu)?.filter((w) => w !== "JAH");
      if (shouted?.length) bad.push(`${v.reference}: ${shouted.join(", ")}`);
      if (/Salmo de David|Al Músico principal|Cántico gradual/.test(t)) bad.push(`${v.reference}: superscription`);
      if (/^[A-ZÁÉÍÓÚÑ]+\.? /.test(t) && /^Psalm 119/.test(v.reference)) bad.push(`${v.reference}: letter heading`);
    }
    expect(bad).toEqual([]);
  });
});
