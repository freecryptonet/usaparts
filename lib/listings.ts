import { query } from "./db";
import { searchItems } from "./ebay/browse";
import type { CachedListing } from "./ebay/normalize";

const TTL_HOURS = 24;

export async function getCachedListings(cacheKey: string): Promise<CachedListing[]> {
  const rows = await query<any>(
    `SELECT item_id, title, price_value, price_currency, condition_name,
            image_url, seller, marketplace, affiliate_url
       FROM ebay_listings_cache
      WHERE cache_key = ? AND expires_at > NOW()
      ORDER BY price_value ASC LIMIT 12`,
    [cacheKey]
  );
  return rows.map((r) => ({
    itemId: r.item_id, title: r.title,
    priceValue: r.price_value, priceCurrency: r.price_currency,
    conditionName: r.condition_name, imageUrl: r.image_url,
    seller: r.seller, marketplace: r.marketplace, affiliateUrl: r.affiliate_url,
  }));
}

export async function refreshCache(cacheKey: string, q: string, categoryIds?: string): Promise<void> {
  const items = await searchItems({ q, categoryIds });
  const expires = new Date(Date.now() + TTL_HOURS * 3600_000);
  await query(`DELETE FROM ebay_listings_cache WHERE cache_key = ?`, [cacheKey]);
  for (const it of items) {
    await query(
      `INSERT INTO ebay_listings_cache
        (cache_key, item_id, title, price_value, price_currency, condition_name,
         image_url, seller, marketplace, affiliate_url, fetched_at, expires_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,NOW(),?)
       ON DUPLICATE KEY UPDATE title=VALUES(title), price_value=VALUES(price_value),
         affiliate_url=VALUES(affiliate_url), fetched_at=NOW(), expires_at=VALUES(expires_at)`,
      [cacheKey, it.itemId, it.title, it.priceValue, it.priceCurrency, it.conditionName,
       it.imageUrl, it.seller, it.marketplace, it.affiliateUrl, expires]
    );
  }
}
