import { normalizeOem } from "@/lib/slug";
import { getCachedListings } from "@/lib/listings";

export const revalidate = 3600;

export default async function Page({ params }: { params: Promise<{ oem: string }> }) {
  const { oem } = await params;
  const norm = normalizeOem(oem);
  const listings = await getCachedListings(`part:${norm}`);
  return (
    <main>
      <h1>Part number {norm}</h1>
      {listings.length === 0 && <p>No listings cached yet for this part number.</p>}
      <ul>
        {listings.map((l) => (
          <li key={l.itemId}>
            <a href={l.affiliateUrl} rel="sponsored nofollow" target="_blank">
              {l.title} — {l.priceValue} {l.priceCurrency} ({l.conditionName})
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
