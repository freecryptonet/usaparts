import { getGenerationBySlug, getCategoryBySlug } from "@/lib/catalog";
import { getCachedListings } from "@/lib/listings";
import { notFound } from "next/navigation";

export const revalidate = 3600;

export default async function Page({ params }: { params: Promise<{ vehicle: string; category: string }> }) {
  const { vehicle, category } = await params;
  const gen = await getGenerationBySlug(vehicle);
  const cat = await getCategoryBySlug(category);
  if (!gen || !cat) notFound();
  const listings = await getCachedListings(`gen:${gen.id}:cat:${cat.id}`);
  return (
    <main>
      <h1>{gen.yearStart}–{gen.yearEnd} {gen.make} {gen.model} — {cat.name}</h1>
      {listings.length === 0 && <p>No listings cached yet — check back shortly.</p>}
      <ul>
        {listings.map((l) => (
          <li key={l.itemId}>
            <a href={l.affiliateUrl} rel="sponsored nofollow" target="_blank">
              {l.imageUrl && <img src={l.imageUrl} alt={l.title} width={120} />}
              <span>{l.title}</span>
              <strong>{l.priceValue} {l.priceCurrency}</strong>
              <em>{l.conditionName} · {l.seller}</em>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ vehicle: string; category: string }> }) {
  const { vehicle, category } = await params;
  const gen = await getGenerationBySlug(vehicle);
  const cat = await getCategoryBySlug(category);
  if (!gen || !cat) return {};
  const title = `${gen.yearStart}–${gen.yearEnd} ${gen.make} ${gen.model} ${cat.name} — usaparts.eu`;
  return { title, description: `Find ${cat.name.toLowerCase()} for the ${gen.make} ${gen.model}. Live eBay listings and prices.` };
}
