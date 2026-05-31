import { describe, it, expect } from "vitest";
import { slugify, normalizeOem, generationSlug } from "@/lib/slug";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Grand Cherokee")).toBe("grand-cherokee");
  });
  it("strips punctuation", () => {
    expect(slugify("F-150 (4WD)")).toBe("f-150-4wd");
  });
});
describe("normalizeOem", () => {
  it("uppercases and removes separators", () => {
    expect(normalizeOem("68225330-ac")).toBe("68225330AC");
    expect(normalizeOem(" 06e 115 562 h ")).toBe("06E115562H");
  });
});
describe("generationSlug", () => {
  it("builds years-make-model", () => {
    expect(generationSlug(2011, 2023, "Dodge", "Charger")).toBe("2011-2023-dodge-charger");
  });
});
