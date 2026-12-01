/* Solarium's pictures of the mounting structure: for each structure height, four views and the QR that opens
   the 3D video of that structure. The quotation PDF shows the set of the height the visitor chose, on page 2.

   `video` is the address the QR holds. The PDF puts it as a link on the QR, so a customer who reads the PDF on
   a phone can open the video with a tap. The two belong together: a new QR from Solarium brings a new address.

   The views stand in the same places for every height: the overall dimensions and the height detail in the
   first row, the named parts and the panels in the second. The files are in public/images/structure. */

import { HEIGHT_SHEET_OPTIONS } from "./quotation";

type HeightLabel = (typeof HEIGHT_SHEET_OPTIONS)[number]["label"];

export type StructurePictureSet = {
  /** The four views, in reading order: top left, top right, bottom left, bottom right. */
  views: readonly [string, string, string, string];
  qr: string;
  /** The address of the 3D video: what the QR holds. */
  video: string;
};

const set = (name: string, video: string): StructurePictureSet => ({
  views: [
    `/images/structure/${name}-dimensions.webp`,
    `/images/structure/${name}-height.webp`,
    `/images/structure/${name}-parts.webp`,
    `/images/structure/${name}-panels.webp`,
  ],
  qr: `/images/structure/${name}-qr.png`,
  video,
});

/* One set for every height of the quotation: a height added to the list without its pictures does not compile. */
export const STRUCTURE_PICTURES: Record<HeightLabel, StructurePictureSet> = {
  "0.5 m": set("0-5m", "https://drive.google.com/file/d/1-UwZosyY_yM8-8DHPhCZEOTMC8PXnzD_/view?usp=drive_link"),
  "1.0 m": set("1m", "https://drive.google.com/file/d/1JK8wOMDrtzfClsiADvuBcbKX2c302fmS/view?usp=drive_link"),
  "2.0 m": set("2m", "https://drive.google.com/file/d/1lcmy-pwhJYhpJFUpGkIRydWfEeYir-Aa/view?usp=drive_link"),
  "3.0 m": set("3m", "https://drive.google.com/file/d/1p4nlzvAMteYSYiSqqnzbOEB8FYUTvk11/view?usp=drive_link"),
};

/** The pictures of a structure height, or null when the height is not one of the list. */
export function structurePicturesFor(height: string): StructurePictureSet | null {
  const chosen = HEIGHT_SHEET_OPTIONS.find((option) => option.label === height);
  return chosen ? STRUCTURE_PICTURES[chosen.label] : null;
}
