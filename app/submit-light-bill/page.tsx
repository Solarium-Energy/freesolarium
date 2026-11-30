import type { Metadata } from "next";
import LightBillForm from "./LightBillForm";
import { SHARE_IMAGE } from "../lib/shareImage";

export const metadata: Metadata = {
  title: "Submit your light bill | Solarium",
  description:
    "Send Solarium your latest light bill and your mobile number. Our team will check it and contact you about subsidy application and solar for your home.",
  alternates: { canonical: "/submit-light-bill" },
  openGraph: {
    // A page's openGraph replaces the layout's, so the rest of it is repeated here.
    title: "Submit your light bill | Solarium",
    description:
      "Send Solarium your latest light bill and your mobile number. Our team will check it and contact you about subsidy application and solar for your home.",
    type: "website",
    locale: "en_IN",
    siteName: "Solarium Green Energy",
    images: [SHARE_IMAGE],
  },
};

export default function SubmitLightBillPage() {
  return <LightBillForm />;
}
