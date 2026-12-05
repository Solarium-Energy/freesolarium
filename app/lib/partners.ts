/* A partner that spreads the link to the order page. Its link carries a campaign source of its own
   (`utm_source`), and a page opened through that link shows the partner's mark: its logo, the headline of the
   campaign and the partner's line at the top of the order page, and its logo and the headline in the head of
   the quotation and order PDFs made on it. The mark follows the page's address: the same visitor on a page of
   the site without the partner's link sees the site's own page, and the order page then asks for a referral. */

export type Partner = {
  /** The partner's own logo: a square picture, with its own size in pixels. */
  logo: { src: string; width: number; height: number; alt: { en: string; gu: string } };
  /** The headline of the campaign. In Gujarati it is word for word the headline of the campaign's printed
      leaflet. Two lines each, for the places that are too narrow for one. The PDF is in English and takes
      the English lines. */
  headline: { en: readonly [string, string]; gu: readonly [string, string] };
  /** The line that names the partnership. */
  line: { en: string; gu: string };
};

const PARTNERS = new Map<string, Partner>([
  [
    "sursagar-dairy",
    {
      logo: {
        src: "/images/partners/sursagar-dairy.png",
        width: 512,
        height: 512,
        alt: { en: "Sursagar Dairy", gu: "સુરસાગર ડેરી" },
      },
      headline: {
        en: ["Dhamaka offer for", "Sursagar Dairy's cattle farmers"],
        gu: ["સુરસાગર ડેરી ના પશુ પાલકો", "માટે ધમાકા ઓફર"],
      },
      line: { en: "In collaboration with Sursagar Dairy", gu: "સુરસાગર ડેરીના સહયોગથી" },
    },
  ],
]);

/** The partner behind a campaign source, or null when the source is no partner's. */
export function partnerOf(source: string): Partner | null {
  return PARTNERS.get(source.trim().toLowerCase()) ?? null;
}
