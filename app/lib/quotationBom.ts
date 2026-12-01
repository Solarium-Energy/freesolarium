/* What the 2.18 kW system includes: Solarium's bill of materials, as it gave it on 1 Dec 2026, with the size
   of the AC cable as Solarium corrected it the same day (2.5 SQ MM). The quotation PDF prints it on page 2.
   It is kept here and typed nowhere else.

   A quantity is one value for every floor, or four values in the order of FLOOR_SHEET_OPTIONS (G+1, G+2,
   G+3, G+4): the cable runs grow with the floor. The quantity of the structure is its height, which is
   the visitor's own choice, so its row is filled in from that choice. */

import { FLOOR_SHEET_OPTIONS, HEIGHT_SHEET_OPTIONS } from "./quotation";

type ByFloor = readonly [string, string, string, string];

type BomRow = {
  description: string;
  specification: string;
  /** One value for every floor, four values by floor, or the chosen structure height. */
  qty: string | ByFloor | "structure-height";
  brand: string;
  warranty: string;
};

export const BOM_218: readonly BomRow[] = [
  { description: "Smart Solar PV Modules", specification: "Bifacial P Type - 545 WP", qty: "4", brand: "Solarium", warranty: "30 Years" },
  { description: "Solar Inverter", specification: "1 Phase - 2.2KW", qty: "1", brand: "Solarium", warranty: "10 Years" },
  { description: "ACDB/DCDB", specification: "As per MNRE Guidelines", qty: "1", brand: "Eaton / HPL / CNS / L&T", warranty: "5 Years" },
  {
    description: "Solar Structure",
    specification: "As per MNRE standards (Hot Dip GI with premium hardware)",
    qty: "structure-height",
    brand: "Solarium Trusted Technology",
    warranty: "",
  },
  { description: "MC4 Connector", specification: "As per MNRE standards", qty: "1 Set", brand: "Dhash PV", warranty: "" },
  { description: "Earthing Rod/Bag/Lightning Arrestor", specification: "Copper Coated 14 mm (01 mtr)", qty: "1 Set", brand: "iTorrent", warranty: "" },
  { description: "PVC Pipe and Fittings", specification: "25 mm", qty: "50 Mtr", brand: "Solarium Trusted Technology", warranty: "" },
  {
    description: "Red & Black DC Cables",
    specification: "CU 1 Core 4 SQ MM",
    qty: ["20 Mtr", "30 Mtr", "30 Mtr", "30 Mtr"],
    brand: "Polycab/Johnson",
    warranty: "",
  },
  { description: "AC Cable", specification: "CU 2 Core 2.5 SQ MM", qty: ["10 Mtr", "20 Mtr", "25 Mtr", "30 Mtr"], brand: "Polycab/Johnson", warranty: "" },
  {
    description: "Earthing Cable",
    specification: "CU 1 Core 2.5 SQ MM",
    qty: ["25 Mtr", "40 Mtr", "50 Mtr", "60 Mtr"],
    brand: "Polycab/Johnson",
    warranty: "",
  },
  {
    description: "LA Earthing Cable",
    specification: "Al 1 Core 16 SQ MM",
    qty: ["12 Mtr", "20 Mtr", "25 Mtr", "30 Mtr"],
    brand: "Genome/Johnson",
    warranty: "",
  },
  // Not in the bill of materials of 1 Dec 2026. Kept from the quotation as it was, so the customer still reads it.
  { description: "Ladder + Walkway", specification: "As per MNRE Guidelines", qty: "Not Included", brand: "Solarium Trusted Technology", warranty: "" },
];

/** The structure's row: the chosen height in metres, or "As per site" when no height of the list is chosen. */
function structureQty(height: string) {
  const chosen = HEIGHT_SHEET_OPTIONS.find((option) => option.label === height);
  if (!chosen) return "As per site";
  return `Height of ${Number.parseFloat(chosen.label)} mtr.`;
}

/**
 * The rows of the table for a floor and a structure height: description, specification, quantity, brand and
 * warranty. A floor that is not in the list reads as the first one (G+1), the system as it is included.
 */
export function bomRows218(floor: string, structureHeight: string): string[][] {
  const floorIndex = Math.max(0, FLOOR_SHEET_OPTIONS.findIndex((option) => option.label === floor));
  return BOM_218.map((row) => {
    const qty = row.qty === "structure-height" ? structureQty(structureHeight) : typeof row.qty === "string" ? row.qty : row.qty[floorIndex];
    return [row.description, row.specification, qty, row.brand, row.warranty];
  });
}
