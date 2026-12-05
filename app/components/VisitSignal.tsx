"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { signalVisit, visitAddress, VISIT_EVERY_MS } from "../lib/visitSignal";

/**
 * Sends the visit signal (`app/lib/visitSignal.ts`) when a page opens, then every minute while the page is in
 * view. It sits in the layout and starts again on each new page. Renders nothing.
 */
export default function VisitSignal() {
  const pathname = usePathname();

  useEffect(() => {
    const address = visitAddress();
    if (!address) return;
    signalVisit(address);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") signalVisit(address);
    }, VISIT_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [pathname]);

  return null;
}
