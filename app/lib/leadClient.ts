/**
 * Browser helpers shared by the quotation card, the order page and the light bill page.
 */

export type LeadMeta = {
  page_url?: string;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

export type PostResult = {
  /** HTTP status, or 0 when the request did not complete. */
  status: number;
  /** Parsed JSON body, or null. */
  body: Record<string, unknown> | null;
};

/** A new id for one submission (UUID v4). */
export function newSubmissionId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID needs a secure context; plain http on a local network has none.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
export type CampaignTags = Partial<Record<(typeof CAMPAIGN_KEYS)[number], string>>;

/** The campaign tags of an address: `utm_source`, `utm_medium` and `utm_campaign`, those that are set. */
export function campaignTags(search: string): CampaignTags {
  const params = new URLSearchParams(search);
  const tags: CampaignTags = {};
  for (const key of CAMPAIGN_KEYS) {
    const value = params.get(key)?.trim();
    if (value) tags[key] = value;
  }
  return tags;
}

/* The tags of the address a visit started on. Kept in memory only, for as long as the site stays open in the
   tab: nothing is stored in the browser. */
let landingTags: CampaignTags | null = null;

/**
 * Notes the campaign tags of the link a visit starts with. A visitor who arrives on one page by an
 * advertisement's link and sends a lead from another page then still counts for that advertisement.
 * The first call wins: later calls change nothing.
 */
export function rememberCampaign() {
  if (landingTags !== null || typeof window === "undefined") return;
  landingTags = campaignTags(window.location.search);
}

/* The mobile number and the PIN code a visitor typed for the quotation, for the light bill page they go on
   to. In memory only. */
let visitorPhone = "";
let visitorPincode = "";

export function rememberVisitorPhone(phone: string) {
  visitorPhone = phone;
}

/** The mobile number typed earlier in this visit, or "". */
export function rememberedVisitorPhone() {
  return visitorPhone;
}

export function rememberVisitorPincode(pincode: string) {
  visitorPincode = pincode;
}

/** The PIN code typed earlier in this visit, or "". */
export function rememberedVisitorPincode() {
  return visitorPincode;
}

/** Where the visitor came from. Empty values are left out. */
export function buildMeta(): LeadMeta {
  const meta: LeadMeta = {};
  // The tags of this page's address. When it has none, the tags the visit started with.
  const here = campaignTags(window.location.search);
  const tags = Object.keys(here).length > 0 ? here : (landingTags ?? {});
  const values: LeadMeta = {
    page_url: `${window.location.origin}${window.location.pathname}`,
    referrer: document.referrer,
    utm_source: tags.utm_source ?? "",
    utm_medium: tags.utm_medium ?? "",
    utm_campaign: tags.utm_campaign ?? "",
  };
  for (const [key, value] of Object.entries(values) as [keyof LeadMeta, string | undefined][]) {
    const trimmed = value?.trim();
    if (trimmed) meta[key] = trimmed;
  }
  return meta;
}

/** The campaign source in this page's own address (`utm_source`): "" when it has none, and on the server. A
    partner's mark follows the address, so a visitor who leaves the partner's link for another page of the site
    sees the site's own pages. The leads still carry the source the visit started with (`buildMeta`). */
export function pageSource() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("utm_source")?.trim() ?? "";
}

/**
 * Test mode is on when the page URL has `?test=1`. The lead routes then pass
 * `"test": true` to the CRM, which checks everything (uploaded files too) and
 * stores nothing.
 */
export function isTestMode() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("test") === "1";
}

/** Routes whose bodies carry `"test": true` in test mode. Upload links are asked for as usual. */
const TEST_ROUTES = new Set(["/api/quote", "/api/order", "/api/light-bill"]);

/** POSTs JSON. Never throws: a network failure comes back as status 0. */
export async function postJson(url: string, body: unknown, options: { keepalive?: boolean } = {}): Promise<PostResult> {
  const payload =
    isTestMode() && TEST_ROUTES.has(url) && typeof body === "object" && body !== null ? { ...body, test: true } : body;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: options.keepalive,
    });
    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }
    const parsed = typeof json === "object" && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
    return { status: response.status, body: parsed };
  } catch {
    return { status: 0, body: null };
  }
}

/** True when a lead route confirmed the submission (200 with ok: true). */
export function isConfirmed(result: PostResult) {
  return result.status === 200 && result.body?.ok === true;
}
