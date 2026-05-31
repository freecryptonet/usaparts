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
