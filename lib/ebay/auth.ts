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
