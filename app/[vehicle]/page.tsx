import { getGenerationBySlug, allCategories } from "@/lib/catalog";
import { notFound } from "next/navigation";
import Link from "next/link";

export const revalidate = 3600;

export default async function Page({ params }: { params: Promise<{ vehicle: string }> }) {
  const { vehicle } = await params;
  const gen = await getGenerationBySlug(vehicle);
  if (!gen) notFound();
  const cats = await allCategories();
  return (
    <main>
      <h1>{gen.yearStart}–{gen.yearEnd} {gen.make} {gen.model} parts</h1>
      <ul>{cats.map((c) => (
        <li key={c.id}><Link href={`/${gen.slug}/${c.slug}`}>{c.name}</Link></li>
      ))}</ul>
    </main>
  );
}
