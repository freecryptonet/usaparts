import { allGenerations, allCategories } from "@/lib/catalog";
import { refreshCache } from "@/lib/listings";

// Budget: each (generation x category) = 1 Browse call. 7 x 5 = 35 calls/run,
// well under 5,000/day. Run a few times per day via cron.
async function main() {
  const gens = await allGenerations();
  const cats = await allCategories();
  let calls = 0;
  for (const g of gens) {
    for (const c of cats) {
      const q = `${g.make} ${g.model} ${c.name}`;
      try {
        await refreshCache(`gen:${g.id}:cat:${c.id}`, q, c.ebayCategoryId ?? undefined);
        calls++;
      } catch (e) {
        console.error(`refresh failed for ${q}:`, (e as Error).message);
      }
    }
  }
  console.log(`refreshed ${calls} cache keys`);
  process.exit(0);
}
main();
