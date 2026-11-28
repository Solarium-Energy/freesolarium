"use client";

import { useLanguage } from "../lib/language";
import Button from "./ui/Button";

/** "Submit Light Bill": opens the light bill page, from the header, the phone menu and wherever else it is needed.
    Never the sun variant, so the page keeps one sun. */
export default function LightBillButton({ block, onClick, onDark }: { block?: boolean; onClick?: () => void; onDark?: boolean }) {
  const { isGu } = useLanguage();
  return (
    <Button variant={onDark ? "on-dark" : "outline"} href="/submit-light-bill" block={block} onClick={onClick}>
      {isGu ? "લાઇટ બિલ મોકલો" : "Submit Light Bill"}
    </Button>
  );
}
