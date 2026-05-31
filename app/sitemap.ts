import type { MetadataRoute } from "next";
import { allGenerations, allCategories } from "@/lib/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://usaparts.eu";
  let gens: Awaited<ReturnType<typeof allGenerations>> = [];
  let cats: Awaited<ReturnType<typeof allCategories>> = [];
  try {
    // DB may be unreachable at build time (e.g. CI without DB); fall back to empty and let ISR populate on the VPS.
    gens = await allGenerations();
    cats = await allCategories();
  } catch {
    gens = []; cats = [];
  }
  const urls: MetadataRoute.Sitemap = [{ url: base }];
  for (const g of gens) {
    urls.push({ url: `${base}/${g.slug}` });
    for (const c of cats) urls.push({ url: `${base}/${g.slug}/${c.slug}` });
  }
  for (const c of cats) urls.push({ url: `${base}/parts/${c.slug}` });
  return urls;
}
