/* A campaign made in Solarium's CRM: its link to the order page carries the campaign's code as `utm_source`, and
   the CRM answers the page with the campaign's public details (contract 1.6 of the CRM, its `campaign` action on
   `lead_intake`). The answer sets the order form within a fixed set (each document required, optional or hidden,
   the email address, the city or village, the referral, up to three questions of the campaign), and gives the
   campaign's mark: its logo, the headline in two lines in English and Gujarati, and the line that names the
   partnership. The page shows that mark at its top and the PDFs made on it carry the logo and the English
   headline. A code the CRM does not know, a paused campaign, an error or no answer within 2 seconds give the
   site's own page. While a campaign's answer has no headline yet, `app/lib/partners.ts` gives the mark of a
   partner it knows; that entry is also the mark while the CRM cannot be reached. */

import { partnerOf } from "./partners";

/** How a document of the order page is asked for. The light bill is never hidden. */
export type DocRule = "required" | "optional" | "hidden";

/** The CRM's kinds of the seven documents of the order page. */
export const CAMPAIGN_DOC_KINDS = [
  "electricity-bill",
  "bank-proof",
  "aadhaar-front",
  "aadhaar-back",
  "pan",
  "house-photo",
  "rooftop-photo",
] as const;
export type CampaignDocKind = (typeof CAMPAIGN_DOC_KINDS)[number];

type Words = { en: string; gu: string };

export type CampaignQuestion = {
  key: string;
  label: Words;
  type: "text" | "yes-no" | "choice";
  /** For a choice: 2 to 6 options. Empty for the other types. */
  options: Words[];
  required: boolean;
};

/** What the order form asks for. */
export type FormRules = {
  documents: Record<CampaignDocKind, DocRule>;
  email: "hidden" | "optional" | "required";
  cityVillage: "required" | "optional";
  referral: "hidden" | "optional";
  questions: CampaignQuestion[];
};

/** The mark at the top of the order page and in the head of page 1 of its PDFs. */
export type CampaignMark = {
  /** A square logo. `src` is a picture of the site or an address on the CRM's public storage. */
  logo: { src: string; remote: boolean; width: number; height: number; alt: string } | null;
  /** The headline's lines, empty lines left out. */
  headline: { en: string[]; gu: string[] };
  line: Words;
};

/** The site's own order page. */
export const PLAIN_FORM: FormRules = {
  documents: {
    "electricity-bill": "required",
    "bank-proof": "required",
    "aadhaar-front": "optional",
    "aadhaar-back": "optional",
    pan: "optional",
    "house-photo": "optional",
    "rooftop-photo": "optional",
  },
  email: "optional",
  cityVillage: "required",
  referral: "optional",
  questions: [],
};

/** A partner's page while the CRM's answer is awaited or failed: as the site's own, without the referral. */
const PARTNER_FORM: FormRules = { ...PLAIN_FORM, referral: "hidden" };

type Campaign = { mark: CampaignMark; form: FormRules };

/** The CRM's answer: a campaign, none (404: unknown or paused), or failed (an error, a wrong answer, no answer in time). */
export type CampaignAnswer = { kind: "campaign"; campaign: Campaign } | { kind: "none" } | { kind: "failed" };

const WAIT_MS = 2000;
const QUESTION_KEY = /^[a-z0-9-]{2,40}$/;
const TEXT_MAX = 200;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown, max = TEXT_MAX) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const words = (value: unknown): Words => (isObject(value) ? { en: str(value.en), gu: str(value.gu) } : { en: "", gu: "" });
const lines = (value: unknown) => (Array.isArray(value) ? value.map((line) => str(line)).filter(Boolean).slice(0, 2) : []);

/** The address of the campaign's logo, when it is an https address on the CRM's own host. */
function logoAddress(value: unknown, crmHost: string): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.host === crmHost ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Reads the CRM's answer. Null when it is not the shape of contract 1.6. */
function readCampaign(body: unknown, crmHost: string): Campaign | null {
  if (!isObject(body) || !isObject(body.documents) || !isObject(body.fields) || !Array.isArray(body.questions)) return null;
  const docs = body.documents;
  const documents = { ...PLAIN_FORM.documents };
  for (const kind of CAMPAIGN_DOC_KINDS) {
    const rule = docs[kind];
    if (rule !== "required" && rule !== "optional" && rule !== "hidden") return null;
    documents[kind] = rule;
  }
  // The light bill is never hidden.
  if (documents["electricity-bill"] === "hidden") documents["electricity-bill"] = "required";

  const fields = body.fields;
  const email = fields.email === "hidden" || fields.email === "required" ? fields.email : "optional";
  const cityVillage = fields.city_village === "optional" ? "optional" : "required";
  const referral = fields.referral === "optional" ? "optional" : "hidden";

  const questions: CampaignQuestion[] = [];
  for (const entry of body.questions.slice(0, 3)) {
    if (!isObject(entry) || typeof entry.key !== "string" || !QUESTION_KEY.test(entry.key)) continue;
    if (questions.some((question) => question.key === entry.key)) continue;
    const type = entry.type === "yes-no" || entry.type === "choice" ? entry.type : entry.type === "text" ? "text" : null;
    const label = words(entry.label);
    if (!type || !label.en) continue;
    const options = type === "choice" && Array.isArray(entry.options) ? entry.options.map(words).filter((option) => option.en).slice(0, 6) : [];
    if (type === "choice" && options.length < 2) continue;
    questions.push({ key: entry.key, label, type, options, required: entry.required === true });
  }

  const name = str(body.name, 120);
  const logoUrl = logoAddress(body.logo_url, crmHost);
  const headline = isObject(body.headline) ? { en: lines(body.headline.en), gu: lines(body.headline.gu) } : { en: [], gu: [] };
  return {
    mark: {
      logo: logoUrl ? { src: logoUrl, remote: true, width: 512, height: 512, alt: name } : null,
      headline,
      line: words(body.line),
    },
    form: { documents, email, cityVillage, referral, questions },
  };
}

/** Asks the CRM for the campaign of a code, waiting 2 seconds at most. Never throws. */
export async function fetchCampaign(code: string): Promise<CampaignAnswer> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const clean = code.trim().toLowerCase();
  if (!base || !clean) return { kind: "failed" };
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), WAIT_MS);
  try {
    const address = `${base}/functions/v1/lead_intake?action=campaign&code=${encodeURIComponent(clean)}`;
    const response = await fetch(address, { signal: controller.signal, credentials: "omit" });
    if (response.status === 404) return { kind: "none" };
    if (response.status !== 200) return { kind: "failed" };
    const campaign = readCampaign(await response.json(), new URL(base).host);
    return campaign ? { kind: "campaign", campaign } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * What the order page shows for its address's campaign source, given the CRM's answer (null while it is awaited):
 * the form's rules and the mark. The campaign's own mark once its headline has words; until then the mark of a
 * partner the site knows. A source the CRM does not know, or a paused campaign, gives the site's own page.
 */
export function campaignView(source: string, answer: CampaignAnswer | null): { form: FormRules; mark: CampaignMark | null } {
  if (!source) return { form: PLAIN_FORM, mark: null };
  if (answer?.kind === "none") return { form: PLAIN_FORM, mark: null };
  const partner = partnerOf(source);
  const partnerMark: CampaignMark | null = partner
    ? {
        logo: { ...partner.logo, remote: false, alt: `${partner.logo.alt.en} / ${partner.logo.alt.gu}` },
        headline: { en: [...partner.headline.en], gu: [...partner.headline.gu] },
        line: partner.line,
      }
    : null;
  if (answer?.kind === "campaign") {
    const { campaign } = answer;
    return { form: campaign.form, mark: campaign.mark.headline.en.length > 0 ? campaign.mark : partnerMark };
  }
  // Awaited, or the CRM could not be reached: a partner's page as before, else the site's own.
  return partnerMark ? { form: PARTNER_FORM, mark: partnerMark } : { form: PLAIN_FORM, mark: null };
}
