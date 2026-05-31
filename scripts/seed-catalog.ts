import { query } from "@/lib/db";
import { slugify, generationSlug } from "@/lib/slug";

const MODELS = [
  { make: "Dodge", model: "Charger", yStart: 2011, yEnd: 2023 },
  { make: "Dodge", model: "Challenger", yStart: 2008, yEnd: 2023 },
  { make: "Jeep", model: "Wrangler", yStart: 2007, yEnd: 2018 },
  { make: "Jeep", model: "Grand Cherokee", yStart: 2011, yEnd: 2021 },
  { make: "Ford", model: "Mustang", yStart: 2015, yEnd: 2023 },
  { make: "Ford", model: "F-150", yStart: 2015, yEnd: 2020 },
  { make: "Chevrolet", model: "Camaro", yStart: 2016, yEnd: 2023 },
];
const CATEGORIES = [
  { name: "Brake Pads", ebay: "33567" },
  { name: "Suspension & Steering", ebay: "33585" },
  { name: "Filters", ebay: "33655" },
  { name: "Engine Parts", ebay: "33615" },
  { name: "Body & Exterior", ebay: "33637" },
];

async function main() {
  for (const c of CATEGORIES) {
    await query(`INSERT IGNORE INTO categories (name, slug, ebay_category_id) VALUES (?,?,?)`,
      [c.name, slugify(c.name), c.ebay]);
  }
  for (const m of MODELS) {
    await query(`INSERT IGNORE INTO makes (name, slug) VALUES (?,?)`, [m.make, slugify(m.make)]);
    const [mk] = await query<any>(`SELECT id FROM makes WHERE slug=?`, [slugify(m.make)]);
    await query(`INSERT IGNORE INTO models (make_id, name, slug) VALUES (?,?,?)`,
      [mk.id, m.model, slugify(m.model)]);
    const [mo] = await query<any>(`SELECT id FROM models WHERE make_id=? AND slug=?`,
      [mk.id, slugify(m.model)]);
    const gslug = generationSlug(m.yStart, m.yEnd, m.make, m.model);
    await query(`INSERT IGNORE INTO generations (model_id, year_start, year_end, slug) VALUES (?,?,?,?)`,
      [mo.id, m.yStart, m.yEnd, gslug]);
  }
  console.log("seed complete");
  process.exit(0);
}
main();
