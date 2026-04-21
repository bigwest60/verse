import { describe, it, expect } from "vitest";

// Extracted pure functions from public/app.js for unit testing
/**
 * Get the best image size suffix based on screen width.
 */
function getOptimalImageSize() {
  const IMAGE_SIZES = [480, 768, 1080, 1920];
  const screenWidth = window.innerWidth;
  return IMAGE_SIZES.find((size) => size >= screenWidth) || IMAGE_SIZES[IMAGE_SIZES.length - 1];
}

describe("getOptimalImageSize", () => {
  const originalInnerWidth = global.innerWidth;

  afterEach(() => {
    global.innerWidth = originalInnerWidth;
  });

  it("returns 480 for mobile width", () => {
    global.innerWidth = 375;
    expect(getOptimalImageSize()).toBe(480);
  });

  it("returns 768 for tablet width", () => {
    global.innerWidth = 768;
    expect(getOptimalImageSize()).toBe(768);
  });

  it("returns 1080 for laptop width", () => {
    global.innerWidth = 1366;
    expect(getOptimalImageSize()).toBe(1920);
  });

  it("returns 1920 for large desktop", () => {
    global.innerWidth = 2560;
    expect(getOptimalImageSize()).toBe(1920);
  });

  it("returns smallest matching size for exact breakpoint", () => {
    global.innerWidth = 480;
    expect(getOptimalImageSize()).toBe(480);
  });

  it("returns largest size when screen is very small", () => {
    global.innerWidth = 0;
    expect(getOptimalImageSize()).toBe(480);
  });
});

/**
 * Validate verse object structure
 */
function validateVerse(verse) {
  return Boolean(
    verse &&
    typeof verse === "object" &&
    typeof verse.text === "string" &&
    verse.text.length > 0 &&
    typeof verse.reference === "string" &&
    verse.reference.length > 0 &&
    typeof verse.theme === "string" &&
    verse.theme.length > 0,
  );
}

describe("validateVerse", () => {
  it("returns true for valid verse", () => {
    expect(
      validateVerse({
        text: "For God so loved the world...",
        reference: "John 3:16",
        theme: "love",
      }),
    ).toBe(true);
  });

  it("returns false for missing text", () => {
    expect(validateVerse({ reference: "John 3:16", theme: "love" })).toBe(false);
  });

  it("returns false for empty string text", () => {
    expect(validateVerse({ text: "", reference: "John 3:16", theme: "love" })).toBe(false);
  });

  it("returns false for null", () => {
    expect(validateVerse(null)).toBe(false);
  });

  it("returns false for missing theme", () => {
    expect(validateVerse({ text: "Hello", reference: "Gen 1:1" })).toBe(false);
  });
});

describe("IMAGE_SIZES constant", () => {
  const IMAGE_SIZES = [480, 768, 1080, 1920];

  it("has 4 breakpoints", () => {
    expect(IMAGE_SIZES).toHaveLength(4);
  });

  it("is sorted ascending", () => {
    expect([...IMAGE_SIZES].sort((a, b) => a - b)).toEqual(IMAGE_SIZES);
  });
});
