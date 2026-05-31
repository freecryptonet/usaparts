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
