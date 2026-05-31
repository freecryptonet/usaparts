import { getAppToken } from "./auth";
import { normalizeItem, type CachedListing } from "./normalize";
import { env } from "@/lib/env";

const MKT_CAMPAIGN: Record<string, string> = {
  EBAY_US: "US", EBAY_DE: "DE", EBAY_GB: "UK",
};

export async function searchItems(opts: {
  q: string;
  categoryIds?: string;
  marketplace?: string;
  limit?: number;
}): Promise<CachedListing[]> {
  const marketplace = opts.marketplace ?? env.defaultMarketplace();
  const token = await getAppToken();
  const params = new URLSearchParams({ q: opts.q, limit: String(opts.limit ?? 12) });
  if (opts.categoryIds) params.set("category_ids", opts.categoryIds);
  const campid = env.campaignId(MKT_CAMPAIGN[marketplace] ?? "US");

  const res = await fetch(
    `https://api.ebay.com/buy/browse/v1/item_summary/search?${params}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-EBAY-C-MARKETPLACE-ID": marketplace,
        ...(campid ? { "X-EBAY-C-ENDUSERCTX": `affiliateCampaignId=${campid}` } : {}),
      },
    }
  );
  if (!res.ok) throw new Error(`Browse error ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { itemSummaries?: any[] };
  return (json.itemSummaries ?? []).map((i) => normalizeItem(i, marketplace));
}
