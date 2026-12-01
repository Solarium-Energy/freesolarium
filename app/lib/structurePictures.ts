/* Solarium's pictures of the mounting structure: for each structure height, four views and the QR that opens
   the 3D video of that structure. The quotation PDF shows the set of the height the visitor chose, on page 2.

   The views stand in the same places for every height: the overall dimensions and the height detail in the
   first row, the named parts and the panels in the second. The files are in public/images/structure. */

import { HEIGHT_SHEET_OPTIONS } from "./quotation";

type HeightLabel = (typeof HEIGHT_SHEET_OPTIONS)[number]["label"];

export type StructurePictureSet = {
  /** The four views, in reading order: top left, top right, bottom left, bottom right. */
  views: readonly [string, string, string, string];
  qr: string;
};

const set = (name: string): StructurePictureSet => ({
  views: [
    `/images/structure/${name}-dimensions.webp`,
    `/images/structure/${name}-height.webp`,
    `/images/structure/${name}-parts.webp`,
    `/images/structure/${name}-panels.webp`,
  ],
  qr: `/images/structure/${name}-qr.png`,
});

/* One set for every height of the quotation: a height added to the list without its pictures does not compile. */
export const STRUCTURE_PICTURES: Record<HeightLabel, StructurePictureSet> = {
  "0.5 m": set("0-5m"),
  "1.0 m": set("1m"),
  "2.0 m": set("2m"),
  "3.0 m": set("3m"),
};

/** The pictures of a structure height, or null when the height is not one of the list. */
export function structurePicturesFor(height: string): StructurePictureSet | null {
  const chosen = HEIGHT_SHEET_OPTIONS.find((option) => option.label === height);
  return chosen ? STRUCTURE_PICTURES[chosen.label] : null;
}
