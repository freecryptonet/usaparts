export interface CachedListing {
  itemId: string;
  title: string;
  priceValue: number | null;
  priceCurrency: string | null;
  conditionName: string | null;
  imageUrl: string | null;
  seller: string | null;
  marketplace: string;
  affiliateUrl: string;
}

export function normalizeItem(raw: any, marketplace: string): CachedListing {
  return {
    itemId: raw.itemId,
    title: raw.title,
    priceValue: raw.price?.value != null ? Number(raw.price.value) : null,
    priceCurrency: raw.price?.currency ?? null,
    conditionName: raw.condition ?? null,
    imageUrl: raw.image?.imageUrl ?? null,
    seller: raw.seller?.username ?? null,
    marketplace,
    affiliateUrl: raw.itemAffiliateWebUrl ?? raw.itemWebUrl,
  };
}
