"use client";

import { useLanguage } from "../lib/language";
import Button from "./ui/Button";

/**
 * "Create your order": the header's second action, also in the phone menu. It opens the order page, where a
 * visitor sees the quotation and sends the documents on one page. It is never the sun: that stays with
 * "Book at ₹0*". Over the hero, where the header is transparent, it takes the outline for dark ground.
 */
export default function OrderButton({ block, onDark, onClick }: { block?: boolean; onDark?: boolean; onClick?: () => void }) {
  const { isGu } = useLanguage();
  return (
    <Button variant={onDark ? "on-dark" : "outline"} href="/order" block={block} onClick={onClick}>
      {isGu ? "તમારો ઓર્ડર બનાવો" : "Create your order"}
    </Button>
  );
}
