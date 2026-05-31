import { getCategoryBySlug, allGenerations } from "@/lib/catalog";
import { notFound } from "next/navigation";
import Link from "next/link";

export const revalidate = 3600;
export default async function Page({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const cat = await getCategoryBySlug(category);
  if (!cat) notFound();
  const gens = await allGenerations();
  return (
    <main>
      <h1>{cat.name} for American cars</h1>
      <ul>{gens.map((g) => (
        <li key={g.id}><Link href={`/${g.slug}/${cat.slug}`}>{g.yearStart}–{g.yearEnd} {g.make} {g.model}</Link></li>
      ))}</ul>
    </main>
  );
}
