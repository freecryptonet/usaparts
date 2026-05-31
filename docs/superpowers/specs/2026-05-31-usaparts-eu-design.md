# usaparts.eu — Design Spec

**Date:** 2026-05-31
**Status:** Approved for planning
**Owner:** Tim (timgvk@gmail.com)
**Domain:** usaparts.eu (already owned, active)

---

## 1. One-liner

A free, SEO-driven catalog where European owners of American cars find the right part —
by vehicle or by OEM/interchange number — see **live in-stock eBay listings with prices**,
and buy via **eBay Partner Network (EPN) affiliate links**. No inventory, no fulfillment.
Revenue = the affiliate click.

## 2. Why this, why now

- **Underserved niche we can actually rank in.** Europeans who own US-brand cars (Dodge,
  Jeep, RAM, Ford, Chevy, etc.) struggle to source parts; local dealers don't stock them and
  buyers routinely turn to US/EU eBay sellers. A brand-new site cannot outrank RockAuto /
  PartSouq / eBay for generic OEM searches, but this lane is wide open.
- **High purchase intent + fast conversion.** Parts buyers buy quickly — critical because the
  EPN cookie window is only ~24h. A parts aggregator monetizes far better than editorial.
- **Reusable engine.** The catalog + eBay integration + affiliate layer is the real asset.
  Once validated here, the *identical* engine rolls onto **oepartssearch.com** (broad,
  all-makes OEM search) — the long-game endgame. Nothing is wasted.
- **Fits the existing international automotive cluster** (autodtcs.com, servicereset.net,
  ownerspecs.com) — natural high-intent cross-link target ("here's the part → buy it here").

## 3. Locked decisions

| Decision | Choice | Rationale |
|---|---|---|
| Positioning | Niche-first (US-brand parts for EU buyers), broad later | Rankable lane; validates engine cheaply before oepartssearch.com |
| Lead domain | **usaparts.eu** | No trademark exposure (vs Mopar = Stellantis TM); broadest niche TAM |
| Feeder domains | moparpart.eu, euromopar.eu, hemiparts.eu, moparshop.nl | Later: 301 redirects or topic landing pages, NOT primary brand |
| Data moat | Build free from eBay + open sources | €0 data cost, fully owned, facts-only (Feist posture) |
| Monetization | EPN affiliate from day one; display ads deferred | Matches "start with eBay affiliate to earn money" |
| Phase 1 models | Charger/Challenger, Wrangler/Grand Cherokee, Mustang, F-150, Camaro | Highest EU resale + parts demand |
| Language | English-only (MVP) | US-car enthusiast scene in Europe operates in English |
| Stack | Next.js 16 + MariaDB on VPS 72.62.154.119, pm2, nginx, Let's Encrypt | Identical to ownerspecs/zonewijzer/freecrypto pattern |

## 4. Architecture

### 4.1 The reusable engine

| Component | Purpose | Source |
|---|---|---|
| **Vehicle catalog** | US makes/models/generations/engines | Reuse ownerspecs data + eBay Taxonomy API + free lists |
| **Parts taxonomy** | Categories (brakes, suspension, engine, body, electrical…) | eBay category tree (Taxonomy API) |
| **OEM part records + cross-refs** | OEM # → description → interchange/supersession → fitment | eBay compatibility data + parts-crossreference.com + Hollander/GitPart + maker catalogs (facts only) |
| **Listing cache** | Live eBay listings keyed by part# / category+vehicle | Browse API, refreshed on cron |
| **Affiliate link builder** | Wrap every eBay URL with Campaign ID + route to visitor's local marketplace | EPN |

### 4.2 Data model (sketch — refine in plan)

- `makes`, `models`, `generations`, `engines` — vehicle catalog (generation-scoped, like ownerspecs)
- `categories` — parts taxonomy (maps to eBay category IDs)
- `parts` — OEM part number, canonical description, category_id
- `part_cross_refs` — part_id ↔ equivalent/superseding number (+ source)
- `part_fitments` — part_id ↔ generation_id/engine_id (+ source)
- `ebay_listings_cache` — item_id, title, price, currency, condition, image, seller, marketplace, affiliate_url, fetched_at, expires_at, keyed by part_id and/or (category_id, generation_id)
- `sources` + `spec_sources` — provenance (≥2 sources per fact, mirrors ownerspecs legal posture)

### 4.3 Data flow

1. **Catalog build (offline/seed):** populate vehicle catalog + parts taxonomy + OEM/cross-ref/fitment from free sources.
2. **Listing refresh (cron):** for each active part# / (category+vehicle), call Browse API, store normalized listings in `ebay_listings_cache` with TTL. Budget calls against 5,000/day cap (prioritize high-traffic pages; widen as Application Growth Check raises the cap).
3. **Page render (ISR/SSG):** pages read from MariaDB only (never live API per pageview). "View on eBay" buttons = affiliate links built at render/request time with the correct marketplace + Campaign ID.
4. **Click → eBay → purchase:** EPN attributes the sale to our Campaign ID; commission paid by eBay.

### 4.4 Page architecture (the SEO surface)

| Page type | URL pattern | Example |
|---|---|---|
| Part-number page | `/part/{oem-number}` | `/part/68225330ac` |
| Vehicle-category page | `/{years}-{make}-{model}/{category}` | `/2011-2023-dodge-charger/brake-pads` |
| Vehicle hub | `/{years}-{make}-{model}` | `/2011-2023-dodge-charger` |
| Category hub | `/parts/{category}` | `/parts/suspension` |
| Editorial guide | `/guides/{slug}` | `/guides/buying-used-us-car-parts-in-europe` |

Internal linking: part ↔ vehicle ↔ category fully cross-linked; guides link into hubs.

## 5. eBay / EPN integration facts (researched 2026-05-31 — verify ★ after signup)

- **EPN join:** free; yields a **Campaign ID** (per marketplace; one account covers ~14 countries). Application reviewed within ~10 business days.
- **Commission:** Auto Parts & Accessories ~**3–5%**, per-item cap ~**$550** ★ (rate card disagrees 3% vs 5% — confirm on approved rate card).
- **Cookie:** ~**24h**; converts if buyer bids/BIN within 24h and completes within 10 days.
- **New-buyer bonus:** **200%** commission for new or 12-month-reactivated buyers.
- **Browse API:** live listings + `checkCompatibility`; **5,000 calls/day** default → must cache. Raise via Application Growth Check.
- **Taxonomy API:** `getCompatibilityProperties` / `getCompatibilityPropertyValues` for fitment aspects; category tree.
- **Marketplace routing:** route each visitor to their local eBay (eBay.de/.co.uk/.com) via correct TLD + rotation ID; still earns. US-brand parts have deepest inventory on **eBay.com** (note import/duty in guides).
- **Rules:** affiliate links only off-eBay; custom promotional methods need EPN written approval.

## 6. Legal posture

Facts only — OEM part numbers, interchange numbers, and fitment are facts (Feist v. Rural),
same posture as ownerspecs. Never copy verbatim catalog text, scanned diagrams, or wholesale
table organization. Track ≥2 sources per fact in `sources`/`spec_sources`. Do **not** scrape
competitor catalogs as the data foundation (ToS/legal risk); free public sources + eBay's own
data only.

## 7. Phasing

### Phase 0 — Foundations
- Register EPN account; obtain Campaign ID(s).
- Create eBay developer account; obtain production keys for Browse + Taxonomy APIs.
- Domain DNS → VPS, Next.js 16 scaffold as pm2 app on a free port (3005 candidate), nginx
  vhost, Let's Encrypt, HTTP→HTTPS redirect, sitemap.xml + robots.txt, coming-soon homepage
  (locked design system, mirrors ownerspecs Phase 0).
- GA4 + Search Console verification.

### Phase 1 — MVP / revenue
- Vehicle catalog for the 5 Phase-1 model families.
- Parts taxonomy seeded from eBay category tree.
- Browse API integration + `ebay_listings_cache` + scheduled refresh (cron) within call budget.
- Affiliate link builder (Campaign ID + marketplace routing).
- Part-number pages + vehicle-category pages + hubs, ISR/SSG.
- **Live affiliate links** — earning-capable as soon as it has traffic.

### Phase 2 — Moat
- Expand OEM cross-reference / interchange dataset and model coverage.
- Editorial guides (find-the-right-part, used-parts buying, import/duty).
- Cross-links from autodtcs / servicereset / ownerspecs.

### Phase 3 — Scale
- Roll the same engine onto **oepartssearch.com** (broad, all-makes OEM search).
- Add marketplaces/languages; pursue eBay Application Growth Check for higher API limits.
- Introduce display ads once traffic justifies.

## 8. Success metrics

- Phase 0: site live, EPN approved, eBay keys working.
- Phase 1: indexed programmatic pages > 0, first affiliate click, first commission.
- Phase 2: organic clicks trending up (GSC); EPN earnings cover hosting; growing indexed pages.
- Phase 3: oepartspartssearch.com live on shared engine.

## 9. Risks & open questions

- **EPN approval** can decline thin/empty sites → launch Phase 1 with real content before
  applying, or apply with the coming-soon + a few guides live. ★ confirm timing.
- **API call budget** (5k/day) constrains refresh frequency early → prioritize high-traffic
  pages; pursue Growth Check. 
- **Data coverage ramp** is the slow part (free sources) → start narrow (5 models), deepen.
- **Cross-border friction** (shipping/duty from US) may deter EU buyers → surface EU-available
  listings first; educate via guides.
- **Commission rate** exact figure ★ verify on approved rate card.
