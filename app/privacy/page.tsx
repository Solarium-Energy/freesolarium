import type { Metadata } from "next";
import LegalPage from "../components/legal/LegalPage";
import { PRIVACY_POLICY } from "../lib/legal";
import { SHARE_IMAGE } from "../lib/shareImage";

export const metadata: Metadata = {
  title: "Privacy Policy | Solarium",
  description:
    "What information Solarium collects through this website, why, who sees it and what you can ask us to do with it, and how Solarium's staff sign in with Google.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    // A page's openGraph replaces the layout's, so the rest of it is repeated here.
    title: "Privacy Policy | Solarium",
    description:
      "What information Solarium collects through this website, why, who sees it and what you can ask us to do with it, and how Solarium's staff sign in with Google.",
    type: "website",
    locale: "en_IN",
    siteName: "Solarium Green Energy",
    images: [SHARE_IMAGE],
  },
};

export default function PrivacyPage() {
  return <LegalPage document={PRIVACY_POLICY} />;
}
