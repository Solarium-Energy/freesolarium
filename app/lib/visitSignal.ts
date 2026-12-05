/**
 * The visit signal: every page of the site tells the Solarium CRM that it is open, so that the CRM can count
 * the visits to the site and to each campaign link (the `visit` action of the CRM's `lead_intake`).
 *
 * A page sends it once when it opens, then every minute while it is in view (`VisitSignal`, in the layout).
 * It carries nothing personal: a random number for the visit, the page's path without its query string, the
 * campaign tags of the link the visit started with, the host of the website the visitor came from, and
 * "phone" or "computer". A failure is silent and never holds the page up.
 *
 * The visit number and the campaign tags are kept in the tab's sessionStorage until the tab is closed, so a
 * visitor who arrives by a campaign link and moves on to other pages still counts for that campaign. A link
 * with other campaign tags starts a new visit. A visit that starts in test mode (`?test=1`) sends nothing.
 * The privacy policy describes all of this (`app/lib/legal.ts`, section 3): a change here changes it first.
 */

import { CAMPAIGN_KEYS, campaignTags, isTestMode, newSubmissionId, type CampaignTags } from "./leadClient";

/** How often a page in view repeats the signal. */
export const VISIT_EVERY_MS = 60_000;

const STORE_KEY = "solarium-visit";

/* The CRM refuses a campaign tag longer than 100 characters and a path longer than 200. */
const TAG_MAX = 100;
const PAGE_MAX = 200;

type Visit = CampaignTags & {
  visit_id: string;
  referrer_host?: string;
  /** The visit started in test mode: it sends nothing. */
  test?: true;
};

type VisitBody = CampaignTags & {
  action: "visit";
  visit_id: string;
  page: string;
  referrer_host?: string;
  device: "phone" | "computer";
};

/** The CRM's address for the signal, on the same Supabase project as the uploads. Null when it is not set. */
export function visitAddress(): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  return base ? `${base}/functions/v1/lead_intake` : null;
}

/* The visit in memory, for browsers that refuse sessionStorage. */
let memoryVisit: Visit | null = null;

function shortTags(tags: CampaignTags): CampaignTags {
  const short: CampaignTags = {};
  for (const key of CAMPAIGN_KEYS) {
    const value = tags[key];
    if (typeof value === "string" && value) short[key] = value.slice(0, TAG_MAX);
  }
  return short;
}

function sameTags(a: CampaignTags, b: CampaignTags) {
  return CAMPAIGN_KEYS.every((key) => (a[key] ?? "") === (b[key] ?? ""));
}

function storedVisit(): Visit | null {
  if (memoryVisit) return memoryVisit;
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.visit_id !== "string" || !/^[0-9a-f-]{36}$/.test(record.visit_id)) return null;
    const visit: Visit = { visit_id: record.visit_id, ...shortTags(record as CampaignTags) };
    if (typeof record.referrer_host === "string" && record.referrer_host) visit.referrer_host = record.referrer_host;
    if (record.test === true) visit.test = true;
    return visit;
  } catch {
    return null;
  }
}

function keepVisit(visit: Visit) {
  memoryVisit = visit;
  try {
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(visit));
  } catch {
    // Kept in memory only.
  }
}

/** The host of the website the visitor came from, or "" when none or when it is this site. */
function referrerHost() {
  try {
    const host = new URL(document.referrer).hostname;
    return host && host !== window.location.hostname ? host : "";
  } catch {
    return "";
  }
}

/** This tab's visit. A new one on the first page, and on a page whose own campaign tags differ from the visit's. */
function currentVisit(): Visit {
  const here = shortTags(campaignTags(window.location.search));
  const kept = storedVisit();
  if (kept && (Object.keys(here).length === 0 || sameTags(here, kept))) {
    memoryVisit = kept;
    return kept;
  }
  const visit: Visit = { visit_id: newSubmissionId(), ...here };
  const host = referrerHost();
  if (host) visit.referrer_host = host;
  if (isTestMode()) visit.test = true;
  keepVisit(visit);
  return visit;
}

/** "phone" for phones and tablets, "computer" otherwise. */
function device(): "phone" | "computer" {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  const agent = nav.userAgent;
  // An iPad asks for the computer site and names itself a Mac, but has a touch screen.
  const iPad = /Macintosh/.test(agent) && nav.maxTouchPoints > 1;
  return nav.userAgentData?.mobile === true || /Mobi|Android|iPhone|iPad|iPod/i.test(agent) || iPad ? "phone" : "computer";
}

/** Sends the signal for the page open now. Silent on any failure. */
export function signalVisit(address: string) {
  try {
    const visit = currentVisit();
    if (visit.test || isTestMode()) return;
    const body: VisitBody = {
      action: "visit",
      visit_id: visit.visit_id,
      page: (window.location.pathname || "/").slice(0, PAGE_MAX),
      ...shortTags(visit),
      device: device(),
    };
    if (visit.referrer_host) body.referrer_host = visit.referrer_host;
    const text = JSON.stringify(body);
    // A beacon with a plain text body goes without a preflight and outlives the page. The CRM answers 204.
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(address, new Blob([text], { type: "text/plain" }))) {
      return;
    }
    void fetch(address, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
      keepalive: true,
      credentials: "omit",
    }).catch(() => undefined);
  } catch {
    // Silent.
  }
}
