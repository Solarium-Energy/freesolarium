"use client";

import { useEffect } from "react";
import { rememberCampaign } from "../lib/leadClient";

/**
 * Notes the campaign tags of the link a visit starts with (see `rememberCampaign`). It sits in the layout, so it
 * runs once, on the page the visitor arrives on, and not again when they move to another page. Renders nothing.
 */
export default function CampaignMemory() {
  useEffect(() => {
    rememberCampaign();
  }, []);
  return null;
}
