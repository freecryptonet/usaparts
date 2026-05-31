# usaparts.eu MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a live, indexable usaparts.eu that shows real eBay listings for US-brand car parts (5 model families) and earns eBay Partner Network commission on every outbound click.

**Architecture:** Next.js 16 (App Router, TypeScript) on the existing Hostinger VPS as a pm2 app behind nginx + Let's Encrypt — identical pattern to ownerspecs/zonewijzer/freecrypto. MariaDB stores the vehicle catalog, parts/fitment data, and a **cached** copy of eBay listings (refreshed by cron, because the Browse API allows only 5,000 calls/day). Pages render from MariaDB only (ISR/SSG) and never call eBay live per pageview. Outbound "View on eBay" links carry the EPN campaign id (via the Browse API `itemAffiliateWebUrl`, with a manual builder fallback).

**Tech Stack:** Next.js 16, TypeScript, MariaDB (`mysql2/promise`), Vitest (unit tests), pm2, nginx, certbot. eBay Browse API + Taxonomy API. eBay Partner Network (EPN).

**Scope:** Phase 0 (foundations) + Phase 1 (MVP/revenue) only. Phases 2 (moat) and 3 (oepartssearch.com) are separate plans.

**Spec:** `docs/superpowers/specs/2026-05-31-usaparts-eu-design.md`

---

## File structure

```
usaparts/
  app/
    layout.tsx                      # root layout, fonts, header/footer
    page.tsx                        # homepage
    part/[oem]/page.tsx             # /part/{oem-number}
    [vehicle]/page.tsx              # /{years}-{make}-{model} vehicle hub
    [vehicle]/[category]/page.tsx   # /{years}-{make}-{model}/{category}
    parts/[category]/page.tsx       # category hub
    guides/[slug]/page.tsx          # editorial guides
    sitemap.ts                      # dynamic sitemap
    robots.ts                       # robots
  lib/
    db.ts                           # MariaDB pool
    env.ts                          # validated env access
    slug.ts                         # slug + OEM-number normalization (pure)
    affiliate.ts                    # EPN link builder (pure)
    ebay/
      auth.ts                       # OAuth app-token client (cached)
      browse.ts                     # Browse API search calls
      normalize.ts                  # raw eBay item -> CachedListing (pure)
    catalog.ts                      # read vehicles/categories/parts/fitment
    listings.ts                     # read + refresh listing cache
  db/
    schema.sql                      # table DDL
  scripts/
    seed-catalog.ts                 # seed 5 model families + categories
    refresh-listings.ts            # cron: refresh ebay_listings_cache
  tests/
    slug.test.ts
    affiliate.test.ts
    ebay-normalize.test.ts
  .env.example
  .gitignore
  package.json
  next.config.ts
  vitest.config.ts
```

---

## Phase 0 — Foundations

### Task 0A: External accounts & keys (manual checklist — no code)

These are account actions Tim performs; capture the outputs in `.env.local` (Task 2).

- [ ] **Join eBay Partner Network** at partnernetwork.ebay.com. Record the **Campaign ID** (per marketplace: US, DE, UK). EPN reviews within ~10 business days — apply early. If declined for thin content, re-apply after Task 12 lands a few real pages.
- [ ] **Create an eBay developer account** at developer.ebay.com. Create a **production keyset** (App ID / Client ID + Cert ID / Client Secret). Request access to **Browse API** and **Taxonomy API** (Buy APIs).
- [ ] **Note the EPN rotation IDs** per marketplace from the EPN dashboard (used only by the manual link-builder fallback).
- [ ] **Confirm the auto-parts commission rate + cap** on the approved EPN rate card (spec marks this ★ unverified: ~3–5%, ~$550 cap).
- [ ] **DNS:** point usaparts.eu A/AAAA records to VPS `72.62.154.119` (via Hostinger DNS).

### Task 1: Scaffold the Next.js app

**Files:**
- Create: `package.json`, `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `app/layout.tsx`, `app/page.tsx`

- [ ] **Step 1: Scaffold**

Run from `F:\projects\usaparts`:
```bash
npx create-next-app@latest . --typescript --app --eslint --no-tailwind --no-src-dir --import-alias "@/*"
npm install mysql2
npm install -D vitest
```

- [ ] **Step 2: Add Vitest config**

Create `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
```

- [ ] **Step 3: Add test script**

In `package.json` `"scripts"`, add: `"test": "vitest run"`.

- [ ] **Step 4: Extend `.gitignore`**

Append:
```
.env.local
.env*.local
/data
*.log
```

- [ ] **Step 5: Verify build + commit**

```bash
npm run build
git add -A && git commit -m "chore: scaffold Next.js app with Vitest"
```
Expected: build succeeds.

### Task 2: Environment config

**Files:**
- Create: `lib/env.ts`, `.env.example`

- [ ] **Step 1: Write `.env.example`**

```
DATABASE_URL=mysql://usaparts:password@127.0.0.1:3306/usaparts
EBAY_CLIENT_ID=
EBAY_CLIENT_SECRET=
EBAY_CAMPAIGN_ID_US=
EBAY_CAMPAIGN_ID_DE=
EBAY_CAMPAIGN_ID_UK=
EBAY_MARKETPLACE_DEFAULT=EBAY_US
```

- [ ] **Step 2: Write `lib/env.ts`**

```ts
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}
export const env = {
  databaseUrl: () => required("DATABASE_URL"),
  ebayClientId: () => required("EBAY_CLIENT_ID"),
  ebayClientSecret: () => required("EBAY_CLIENT_SECRET"),
  campaignId: (mkt: string) => process.env[`EBAY_CAMPAIGN_ID_${mkt}`] ?? "",
  defaultMarketplace: () => process.env.EBAY_MARKETPLACE_DEFAULT ?? "EBAY_US",
};
```

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat: add validated env config"
```

### Task 3: Database schema + pool

**Files:**
- Create: `db/schema.sql`, `lib/db.ts`

- [ ] **Step 1: Write `db/schema.sql`**

```sql
CREATE TABLE makes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  slug VARCHAR(64) NOT NULL UNIQUE
);
CREATE TABLE models (
  id INT AUTO_INCREMENT PRIMARY KEY,
  make_id INT NOT NULL,
  name VARCHAR(96) NOT NULL,
  slug VARCHAR(96) NOT NULL,
  UNIQUE KEY uq_model (make_id, slug),
  FOREIGN KEY (make_id) REFERENCES makes(id)
);
CREATE TABLE generations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  model_id INT NOT NULL,
  year_start SMALLINT NOT NULL,
  year_end SMALLINT NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,   -- e.g. 2011-2023-dodge-charger
  FOREIGN KEY (model_id) REFERENCES models(id)
);
CREATE TABLE categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(96) NOT NULL,
  slug VARCHAR(96) NOT NULL UNIQUE,
  ebay_category_id VARCHAR(16)
);
CREATE TABLE parts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  oem_number VARCHAR(64) NOT NULL,
  oem_number_norm VARCHAR(64) NOT NULL UNIQUE,  -- normalized for lookup
  description VARCHAR(255),
  category_id INT,
  FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE TABLE part_cross_refs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  part_id INT NOT NULL,
  equivalent_number VARCHAR(64) NOT NULL,
  source VARCHAR(96),
  FOREIGN KEY (part_id) REFERENCES parts(id)
);
CREATE TABLE part_fitments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  part_id INT NOT NULL,
  generation_id INT NOT NULL,
  source VARCHAR(96),
  UNIQUE KEY uq_fit (part_id, generation_id),
  FOREIGN KEY (part_id) REFERENCES parts(id),
  FOREIGN KEY (generation_id) REFERENCES generations(id)
);
CREATE TABLE ebay_listings_cache (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cache_key VARCHAR(191) NOT NULL,     -- e.g. part:{oem_norm} or gen:{genId}:cat:{catId}
  item_id VARCHAR(40) NOT NULL,
  title VARCHAR(255) NOT NULL,
  price_value DECIMAL(10,2),
  price_currency VARCHAR(8),
  condition_name VARCHAR(48),
  image_url VARCHAR(512),
  seller VARCHAR(96),
  marketplace VARCHAR(16) NOT NULL,
  affiliate_url VARCHAR(1024) NOT NULL,
  fetched_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  UNIQUE KEY uq_item (cache_key, item_id),
  KEY idx_key (cache_key, expires_at)
);
```

- [ ] **Step 2: Write `lib/db.ts`**

```ts
import mysql from "mysql2/promise";
import { env } from "./env";

let pool: mysql.Pool | null = null;
export function db(): mysql.Pool {
  if (!pool) pool = mysql.createPool({ uri: env.databaseUrl(), connectionLimit: 5 });
  return pool;
}
export async function query<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await db().query(sql, params);
  return rows as T[];
}
```

- [ ] **Step 3: Create DB locally and apply schema**

```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS usaparts; CREATE USER IF NOT EXISTS 'usaparts'@'127.0.0.1' IDENTIFIED BY 'devpass'; GRANT ALL ON usaparts.* TO 'usaparts'@'127.0.0.1';"
mysql -u usaparts -pdevpass usaparts < db/schema.sql
```
Expected: no errors; `SHOW TABLES;` lists 8 tables.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: add MariaDB schema and connection pool"
```

---

## Phase 1 — MVP / revenue

### Task 4: Slug + OEM-number normalization (pure, TDD)

**Files:**
- Create: `lib/slug.ts`
- Test: `tests/slug.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { slugify, normalizeOem, generationSlug } from "@/lib/slug";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Grand Cherokee")).toBe("grand-cherokee");
  });
  it("strips punctuation", () => {
    expect(slugify("F-150 (4WD)")).toBe("f-150-4wd");
  });
});
describe("normalizeOem", () => {
  it("uppercases and removes separators", () => {
    expect(normalizeOem("68225330-ac")).toBe("68225330AC");
    expect(normalizeOem(" 06e 115 562 h ")).toBe("06E115562H");
  });
});
describe("generationSlug", () => {
  it("builds years-make-model", () => {
    expect(generationSlug(2011, 2023, "Dodge", "Charger")).toBe("2011-2023-dodge-charger");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/slug.test.ts`
Expected: FAIL — module not found / functions undefined.

- [ ] **Step 3: Implement `lib/slug.ts`**

```ts
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
export function normalizeOem(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
export function generationSlug(yStart: number, yEnd: number, make: string, model: string): string {
  return `${yStart}-${yEnd}-${slugify(make)}-${slugify(model)}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/slug.test.ts`
Expected: PASS (6 assertions).

- [ ] **Step 5: Commit**

```bash
git add lib/slug.ts tests/slug.test.ts && git commit -m "feat: add slug and OEM normalization helpers"
```

### Task 5: EPN affiliate link builder (pure, TDD)

**Files:**
- Create: `lib/affiliate.ts`
- Test: `tests/affiliate.test.ts`

Background: EPN deep links append these params to any eBay item URL: `mkevt=1`, `mkcid=1` (channel = ePN), `mkrid={rotationId}`, `campid={campaignId}`, `toolid=10001`, optional `customid`. The Browse API can also return a prebuilt `itemAffiliateWebUrl`; this builder is the fallback and the canonical source of the param set.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { buildAffiliateUrl } from "@/lib/affiliate";

describe("buildAffiliateUrl", () => {
  it("appends EPN params", () => {
    const url = buildAffiliateUrl({
      itemWebUrl: "https://www.ebay.com/itm/123",
      campaignId: "5338000000",
      rotationId: "711-53200-19255-0",
      customId: "part-abc",
    });
    const u = new URL(url);
    expect(u.searchParams.get("mkevt")).toBe("1");
    expect(u.searchParams.get("mkcid")).toBe("1");
    expect(u.searchParams.get("mkrid")).toBe("711-53200-19255-0");
    expect(u.searchParams.get("campid")).toBe("5338000000");
    expect(u.searchParams.get("toolid")).toBe("10001");
    expect(u.searchParams.get("customid")).toBe("part-abc");
  });
  it("preserves existing query params on the item url", () => {
    const url = buildAffiliateUrl({
      itemWebUrl: "https://www.ebay.com/itm/123?var=9",
      campaignId: "c", rotationId: "r",
    });
    expect(new URL(url).searchParams.get("var")).toBe("9");
  });
  it("omits customid when not provided", () => {
    const url = buildAffiliateUrl({ itemWebUrl: "https://www.ebay.com/itm/1", campaignId: "c", rotationId: "r" });
    expect(new URL(url).searchParams.has("customid")).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/affiliate.test.ts`
Expected: FAIL — `buildAffiliateUrl` undefined.

- [ ] **Step 3: Implement `lib/affiliate.ts`**

```ts
export interface AffiliateLinkInput {
  itemWebUrl: string;
  campaignId: string;
  rotationId: string;
  customId?: string;
}
export function buildAffiliateUrl(input: AffiliateLinkInput): string {
  const u = new URL(input.itemWebUrl);
  u.searchParams.set("mkevt", "1");
  u.searchParams.set("mkcid", "1");
  u.searchParams.set("mkrid", input.rotationId);
  u.searchParams.set("campid", input.campaignId);
  u.searchParams.set("toolid", "10001");
  if (input.customId) u.searchParams.set("customid", input.customId);
  return u.toString();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/affiliate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/affiliate.ts tests/affiliate.test.ts && git commit -m "feat: add EPN affiliate link builder"
```

### Task 6: eBay item normalizer (pure, TDD)

**Files:**
- Create: `lib/ebay/normalize.ts`
- Test: `tests/ebay-normalize.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { normalizeItem } from "@/lib/ebay/normalize";

const raw = {
  itemId: "v1|123|0",
  title: "Front Brake Pads",
  price: { value: "42.50", currency: "USD" },
  condition: "New",
  image: { imageUrl: "https://i.ebayimg.com/x.jpg" },
  seller: { username: "partsguy" },
  itemWebUrl: "https://www.ebay.com/itm/123",
  itemAffiliateWebUrl: "https://www.ebay.com/itm/123?campid=c",
};

describe("normalizeItem", () => {
  it("maps fields into a CachedListing", () => {
    const r = normalizeItem(raw, "EBAY_US");
    expect(r.itemId).toBe("v1|123|0");
    expect(r.title).toBe("Front Brake Pads");
    expect(r.priceValue).toBe(42.5);
    expect(r.priceCurrency).toBe("USD");
    expect(r.conditionName).toBe("New");
    expect(r.imageUrl).toBe("https://i.ebayimg.com/x.jpg");
    expect(r.seller).toBe("partsguy");
    expect(r.marketplace).toBe("EBAY_US");
    expect(r.affiliateUrl).toBe("https://www.ebay.com/itm/123?campid=c");
  });
  it("falls back to itemWebUrl when affiliate url is absent", () => {
    const { itemAffiliateWebUrl, ...noAff } = raw;
    const r = normalizeItem(noAff, "EBAY_US");
    expect(r.affiliateUrl).toBe("https://www.ebay.com/itm/123");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ebay-normalize.test.ts`
Expected: FAIL — `normalizeItem` undefined.

- [ ] **Step 3: Implement `lib/ebay/normalize.ts`**

```ts
export interface CachedListing {
  itemId: string;
  title: string;
  priceValue: number | null;
  priceCurrency: string | null;
  conditionName: string | null;
  imageUrl: string | null;
  seller: string | null;
  marketplace: string;
  affiliateUrl: string;
}
export function normalizeItem(raw: any, marketplace: string): CachedListing {
  return {
    itemId: raw.itemId,
    title: raw.title,
    priceValue: raw.price?.value != null ? Number(raw.price.value) : null,
    priceCurrency: raw.price?.currency ?? null,
    conditionName: raw.condition ?? null,
    imageUrl: raw.image?.imageUrl ?? null,
    seller: raw.seller?.username ?? null,
    marketplace,
    affiliateUrl: raw.itemAffiliateWebUrl ?? raw.itemWebUrl,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ebay-normalize.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/ebay/normalize.ts tests/ebay-normalize.test.ts && git commit -m "feat: add eBay item normalizer"
```

### Task 7: eBay OAuth application-token client

**Files:**
- Create: `lib/ebay/auth.ts`

Background: Browse API uses an application access token via the OAuth client-credentials grant. Token endpoint: `https://api.ebay.com/identity/v1/oauth2/token`, `Authorization: Basic base64(clientId:clientSecret)`, body `grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope`. Tokens last ~2h — cache in memory.

- [ ] **Step 1: Implement `lib/ebay/auth.ts`**

```ts
import { env } from "@/lib/env";

let cached: { token: string; expiresAt: number } | null = null;

export async function getAppToken(now = Date.now()): Promise<string> {
  if (cached && cached.expiresAt > now + 60_000) return cached.token;
  const basic = Buffer.from(`${env.ebayClientId()}:${env.ebayClientSecret()}`).toString("base64");
  const res = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=" +
      encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
  });
  if (!res.ok) throw new Error(`eBay token error ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: json.access_token, expiresAt: now + json.expires_in * 1000 };
  return cached.token;
}
```

- [ ] **Step 2: Smoke test with real keys (requires `.env.local`)**

```bash
node --env-file=.env.local -e "import('./lib/ebay/auth.ts').then(m=>m.getAppToken()).then(t=>console.log('OK', t.slice(0,12)))" 2>&1 || echo "wire keys first"
```
Expected: prints `OK <token-prefix>` once production keys are set. (Skip until Task 0A done.)

- [ ] **Step 3: Commit**

```bash
git add lib/ebay/auth.ts && git commit -m "feat: add eBay OAuth app-token client"
```

### Task 8: eBay Browse search

**Files:**
- Create: `lib/ebay/browse.ts`

Background: `GET https://api.ebay.com/buy/browse/v1/item_summary/search?q=...&category_ids=...&limit=...`. Headers: `Authorization: Bearer <token>`, `X-EBAY-C-MARKETPLACE-ID: <marketplace>`, and `X-EBAY-C-ENDUSERCTX: affiliateCampaignId=<campid>` to receive `itemAffiliateWebUrl` in results.

- [ ] **Step 1: Implement `lib/ebay/browse.ts`**

```ts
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
```

- [ ] **Step 2: Commit**

```bash
git add lib/ebay/browse.ts && git commit -m "feat: add eBay Browse search client"
```

### Task 9: Listing cache layer

**Files:**
- Create: `lib/listings.ts`

- [ ] **Step 1: Implement `lib/listings.ts`**

```ts
import { query } from "./db";
import { searchItems } from "./ebay/browse";
import type { CachedListing } from "./ebay/normalize";

const TTL_HOURS = 24;

export async function getCachedListings(cacheKey: string): Promise<CachedListing[]> {
  const rows = await query<any>(
    `SELECT item_id, title, price_value, price_currency, condition_name,
            image_url, seller, marketplace, affiliate_url
       FROM ebay_listings_cache
      WHERE cache_key = ? AND expires_at > NOW()
      ORDER BY price_value ASC LIMIT 12`,
    [cacheKey]
  );
  return rows.map((r) => ({
    itemId: r.item_id, title: r.title,
    priceValue: r.price_value, priceCurrency: r.price_currency,
    conditionName: r.condition_name, imageUrl: r.image_url,
    seller: r.seller, marketplace: r.marketplace, affiliateUrl: r.affiliate_url,
  }));
}

export async function refreshCache(cacheKey: string, q: string, categoryIds?: string): Promise<void> {
  const items = await searchItems({ q, categoryIds });
  const expires = new Date(Date.now() + TTL_HOURS * 3600_000);
  await query(`DELETE FROM ebay_listings_cache WHERE cache_key = ?`, [cacheKey]);
  for (const it of items) {
    await query(
      `INSERT INTO ebay_listings_cache
        (cache_key, item_id, title, price_value, price_currency, condition_name,
         image_url, seller, marketplace, affiliate_url, fetched_at, expires_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,NOW(),?)
       ON DUPLICATE KEY UPDATE title=VALUES(title), price_value=VALUES(price_value),
         affiliate_url=VALUES(affiliate_url), fetched_at=NOW(), expires_at=VALUES(expires_at)`,
      [cacheKey, it.itemId, it.title, it.priceValue, it.priceCurrency, it.conditionName,
       it.imageUrl, it.seller, it.marketplace, it.affiliateUrl, expires]
    );
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/listings.ts && git commit -m "feat: add listing cache read/refresh layer"
```

### Task 10: Catalog seed (5 model families)

**Files:**
- Create: `scripts/seed-catalog.ts`

- [ ] **Step 1: Implement `scripts/seed-catalog.ts`**

```ts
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
```

- [ ] **Step 2: Run the seed**

```bash
node --env-file=.env.local --experimental-strip-types scripts/seed-catalog.ts
```
Expected: `seed complete`; `SELECT COUNT(*) FROM generations;` returns 7.

- [ ] **Step 3: Commit**

```bash
git add scripts/seed-catalog.ts && git commit -m "feat: seed catalog with 5 model families and categories"
```

### Task 11: Catalog read layer

**Files:**
- Create: `lib/catalog.ts`

- [ ] **Step 1: Implement `lib/catalog.ts`**

```ts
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
```

- [ ] **Step 2: Commit**

```bash
git add lib/catalog.ts && git commit -m "feat: add catalog read layer"
```

### Task 12: Pages (vehicle-category, vehicle hub, part, category hub, home)

**Files:**
- Create: `app/[vehicle]/[category]/page.tsx`, `app/[vehicle]/page.tsx`, `app/part/[oem]/page.tsx`, `app/parts/[category]/page.tsx`
- Modify: `app/page.tsx`, `app/layout.tsx`

- [ ] **Step 1: Shared listing card + vehicle-category page**

Create `app/[vehicle]/[category]/page.tsx`:
```tsx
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
```

- [ ] **Step 2: Vehicle hub page**

Create `app/[vehicle]/page.tsx`:
```tsx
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
```

- [ ] **Step 3: Part-number page**

Create `app/part/[oem]/page.tsx`:
```tsx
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
```

- [ ] **Step 4: Category hub + homepage**

Create `app/parts/[category]/page.tsx`:
```tsx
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
```

Replace `app/page.tsx`:
```tsx
import { allGenerations } from "@/lib/catalog";
import Link from "next/link";

export const revalidate = 3600;
export default async function Home() {
  const gens = await allGenerations();
  return (
    <main>
      <h1>usaparts.eu — parts for American cars in Europe</h1>
      <p>Find the right part by vehicle or OEM number, with live eBay listings.</p>
      <h2>Browse by vehicle</h2>
      <ul>{gens.map((g) => (
        <li key={g.id}><Link href={`/${g.slug}`}>{g.yearStart}–{g.yearEnd} {g.make} {g.model}</Link></li>
      ))}</ul>
    </main>
  );
}
```

- [ ] **Step 5: Build + commit**

```bash
npm run build
git add app && git commit -m "feat: add vehicle, category, and part pages"
```
Expected: build succeeds.

### Task 13: Listing-refresh cron script

**Files:**
- Create: `scripts/refresh-listings.ts`

- [ ] **Step 1: Implement `scripts/refresh-listings.ts`**

```ts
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
```

- [ ] **Step 2: Run once with real keys**

```bash
node --env-file=.env.local --experimental-strip-types scripts/refresh-listings.ts
```
Expected: `refreshed 35 cache keys`; `SELECT COUNT(*) FROM ebay_listings_cache;` > 0. (Requires Task 0A keys + EPN campaign id.)

- [ ] **Step 3: Commit**

```bash
git add scripts/refresh-listings.ts && git commit -m "feat: add scheduled listing-refresh script"
```

### Task 14: SEO — sitemap, robots, structured data

**Files:**
- Create: `app/sitemap.ts`, `app/robots.ts`

- [ ] **Step 1: Implement `app/robots.ts`**

```ts
import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://usaparts.eu/sitemap.xml",
  };
}
```

- [ ] **Step 2: Implement `app/sitemap.ts`**

```ts
import type { MetadataRoute } from "next";
import { allGenerations, allCategories } from "@/lib/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://usaparts.eu";
  const gens = await allGenerations();
  const cats = await allCategories();
  const urls: MetadataRoute.Sitemap = [{ url: base }];
  for (const g of gens) {
    urls.push({ url: `${base}/${g.slug}` });
    for (const c of cats) urls.push({ url: `${base}/${g.slug}/${c.slug}` });
  }
  for (const c of cats) urls.push({ url: `${base}/parts/${c.slug}` });
  return urls;
}
```

- [ ] **Step 3: Build + commit**

```bash
npm run build
git add app/sitemap.ts app/robots.ts && git commit -m "feat: add sitemap and robots"
```

### Task 15: Deploy to VPS (manual checklist)

Mirror the ownerspecs/zonewijzer deploy. No automated test — verify by hitting the live URL.

- [ ] **Step 1:** Push repo to GitHub (freecryptonet org, matching the cluster) and clone to `/home/deploy/usaparts` on VPS `72.62.154.119`.
- [ ] **Step 2:** Create MariaDB schema `usaparts` + user on the VPS; apply `db/schema.sql`; run `seed-catalog.ts`.
- [ ] **Step 3:** Set `.env.local` on the VPS (DATABASE_URL local, eBay keys, campaign ids).
- [ ] **Step 4:** `npm ci && npm run build`; start as pm2 app `usaparts` on a free port (3005 candidate): `pm2 start npm --name usaparts -- start`.
- [ ] **Step 5:** nginx vhost `/etc/nginx/sites-available/usaparts.eu` → `proxy_pass http://127.0.0.1:3005`; enable; `nginx -t && systemctl reload nginx`.
- [ ] **Step 6:** `certbot --nginx -d usaparts.eu -d www.usaparts.eu`; confirm HTTP→HTTPS 301.
- [ ] **Step 7:** Add cron: run `refresh-listings.ts` 3×/day (e.g. `0 */8 * * *`).
- [ ] **Step 8:** Verify: `https://usaparts.eu/` loads; a vehicle-category page shows cached listings; an outbound link contains `campid=`. Submit sitemap in Search Console; add GA4.

---

## Self-review

**Spec coverage:**
- Reusable engine (catalog, taxonomy, OEM/cross-ref/fitment, listing cache, affiliate builder) → Tasks 3, 5, 6, 9, 10, 11 (cross-ref/fitment tables exist in schema; population is Phase 2 — noted).
- SEO surface (part, vehicle-category, hubs, guides) → Task 12 (guides page is Phase 2 content; route deferred — acceptable, not MVP-critical).
- Stack/infra → Tasks 1, 3, 15.
- Monetization (EPN day one) → Tasks 5, 8, 13, 15.
- eBay API constraints (5k/day → cache) → Tasks 9, 13 (call budget documented: 35/run).
- Legal posture (facts only, ≥2 sources) → schema `source` columns; enforced during Phase 2 population.
- Phasing → plan scoped to Phase 0 + 1 explicitly.

**Gaps intentionally deferred to Phase 2:** OEM cross-reference/fitment data population, part-number cache refresh (Task 13 currently refreshes vehicle-category keys; part-number keys get populated once parts are seeded in Phase 2), editorial guides, cluster cross-links. The schema and page routes already accommodate them.

**Placeholder scan:** none — all steps have concrete code/commands.

**Type consistency:** `CachedListing` shape consistent across `normalize.ts`, `browse.ts`, `listings.ts`. `Generation`/`Category` consistent across `catalog.ts` and pages. `buildAffiliateUrl` input matches its test.

---

## Notes for the implementer

- **Next.js 16 params are async** — always `await params` (shown in pages).
- **Do not call eBay in pages** — pages read only from `ebay_listings_cache`. All eBay calls happen in `scripts/refresh-listings.ts`.
- **Affiliate compliance:** outbound links use `rel="sponsored nofollow"`. The campaign id arrives via the Browse API `itemAffiliateWebUrl` (set through `X-EBAY-C-ENDUSERCTX`); `lib/affiliate.ts` is the fallback if a raw `itemWebUrl` must be wrapped.
- **TS execution:** scripts use `node --experimental-strip-types` (Node ≥ 22). If unavailable on the VPS, compile with `tsx` instead.
