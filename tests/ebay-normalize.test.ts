import { describe, it, expect } from "vitest";
import { normalizeItem } from "@/lib/ebay/normalize";

const raw = {
  itemId: "v1|123|0",
  title: "Front Brake Pads",
  price: { value: "42.50", currency: "USD" },
  condition: "New",
  image: { imageUrl: "https://i.ebayimg.com/x.jpg" },
  seller: { username: "partsguy" },
  itemWebUrl: "https://www.ebay.com/itm/123",
  itemAffiliateWebUrl: "https://www.ebay.com/itm/123?campid=c",
};

describe("normalizeItem", () => {
  it("maps fields into a CachedListing", () => {
    const r = normalizeItem(raw, "EBAY_US");
    expect(r.itemId).toBe("v1|123|0");
    expect(r.title).toBe("Front Brake Pads");
    expect(r.priceValue).toBe(42.5);
    expect(r.priceCurrency).toBe("USD");
    expect(r.conditionName).toBe("New");
    expect(r.imageUrl).toBe("https://i.ebayimg.com/x.jpg");
    expect(r.seller).toBe("partsguy");
    expect(r.marketplace).toBe("EBAY_US");
    expect(r.affiliateUrl).toBe("https://www.ebay.com/itm/123?campid=c");
  });
  it("falls back to itemWebUrl when affiliate url is absent", () => {
    const { itemAffiliateWebUrl, ...noAff } = raw;
    const r = normalizeItem(noAff, "EBAY_US");
    expect(r.affiliateUrl).toBe("https://www.ebay.com/itm/123");
  });
});
