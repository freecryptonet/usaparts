import { query } from "./db";

export interface Generation {
  id: number; slug: string; yearStart: number; yearEnd: number;
  make: string; makeSlug: string; model: string; modelSlug: string;
}
export interface Category { id: number; name: string; slug: string; ebayCategoryId: string | null; }

export async function getGenerationBySlug(slug: string): Promise<Generation | null> {
  const rows = await query<any>(
    `SELECT g.id, g.slug, g.year_start, g.year_end,
            mk.name make, mk.slug make_slug, mo.name model, mo.slug model_slug
       FROM generations g
       JOIN models mo ON mo.id = g.model_id
       JOIN makes mk ON mk.id = mo.make_id
      WHERE g.slug = ?`, [slug]);
  if (!rows[0]) return null;
  const r = rows[0];
  return { id: r.id, slug: r.slug, yearStart: r.year_start, yearEnd: r.year_end,
    make: r.make, makeSlug: r.make_slug, model: r.model, modelSlug: r.model_slug };
}
export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const rows = await query<any>(`SELECT id, name, slug, ebay_category_id FROM categories WHERE slug=?`, [slug]);
  if (!rows[0]) return null;
  const r = rows[0];
  return { id: r.id, name: r.name, slug: r.slug, ebayCategoryId: r.ebay_category_id };
}
export async function allGenerations(): Promise<Generation[]> {
  const rows = await query<any>(
    `SELECT g.id, g.slug, g.year_start, g.year_end,
            mk.name make, mk.slug make_slug, mo.name model, mo.slug model_slug
       FROM generations g JOIN models mo ON mo.id=g.model_id JOIN makes mk ON mk.id=mo.make_id`);
  return rows.map((r) => ({ id: r.id, slug: r.slug, yearStart: r.year_start, yearEnd: r.year_end,
    make: r.make, makeSlug: r.make_slug, model: r.model, modelSlug: r.model_slug }));
}
export async function allCategories(): Promise<Category[]> {
  const rows = await query<any>(`SELECT id, name, slug, ebay_category_id FROM categories`);
  return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, ebayCategoryId: r.ebay_category_id }));
}
