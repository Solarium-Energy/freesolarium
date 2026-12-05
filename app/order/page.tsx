import type { Metadata } from "next";
import { Suspense } from "react";
import OrderForm, { OrderFormForAddress } from "./OrderForm";
import { SHARE_IMAGE } from "../lib/shareImage";

const TITLE = "Create your 2.18 kW Order | Solarium";
const DESCRIPTION =
  "Choose your 2.18 kW home solar system, see your quotation and send your documents on one page. Our team will check them and contact you to confirm your order.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/order" },
  openGraph: {
    // A page's openGraph replaces the layout's, so the rest of it is repeated here.
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    locale: "en_IN",
    siteName: "Solarium Green Energy",
    images: [SHARE_IMAGE],
  },
};

/* The page is built ahead as plain HTML with the form in it (the fallback). In the browser the form then
   follows the address: see OrderFormForAddress. */
export default function OrderPage() {
  return (
    <Suspense fallback={<OrderForm />}>
      <OrderFormForAddress />
    </Suspense>
  );
}
