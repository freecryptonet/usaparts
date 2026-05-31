import { describe, it, expect } from "vitest";
import { buildAffiliateUrl } from "@/lib/affiliate";

describe("buildAffiliateUrl", () => {
  it("appends EPN params", () => {
    const url = buildAffiliateUrl({
      itemWebUrl: "https://www.ebay.com/itm/123",
      campaignId: "5338000000",
      rotationId: "711-53200-19255-0",
      customId: "part-abc",
    });
    const u = new URL(url);
    expect(u.searchParams.get("mkevt")).toBe("1");
    expect(u.searchParams.get("mkcid")).toBe("1");
    expect(u.searchParams.get("mkrid")).toBe("711-53200-19255-0");
    expect(u.searchParams.get("campid")).toBe("5338000000");
    expect(u.searchParams.get("toolid")).toBe("10001");
    expect(u.searchParams.get("customid")).toBe("part-abc");
  });
  it("preserves existing query params on the item url", () => {
    const url = buildAffiliateUrl({
      itemWebUrl: "https://www.ebay.com/itm/123?var=9",
      campaignId: "c", rotationId: "r",
    });
    expect(new URL(url).searchParams.get("var")).toBe("9");
  });
  it("omits customid when not provided", () => {
    const url = buildAffiliateUrl({ itemWebUrl: "https://www.ebay.com/itm/1", campaignId: "c", rotationId: "r" });
    expect(new URL(url).searchParams.has("customid")).toBe(false);
  });
});
