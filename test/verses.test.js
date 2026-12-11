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
const REQUIRED = ["web", "kjv", "bsb", "asv"];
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

  it("declares the five translations and WEB as default", () => {
    expect(Object.keys(data.translations).sort()).toEqual(["asv", "bsb", "kjv", "niv", "web"]);
    for (const t of Object.values(data.translations)) {
      expect(typeof t.name).toBe("string");
      expect(typeof t.abbr).toBe("string");
    }
    expect(data.translations.niv.notice).toMatch(/Biblica/);
    expect(data.defaultTranslation).toBe("web");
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

  it("has non-empty WEB, KJV, BSB and ASV text for every verse", () => {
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
});
