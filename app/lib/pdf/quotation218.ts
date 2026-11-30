/* The quotation for the standard 2.18 kW system: three A4 pages, generated, with nothing to fill in by hand and
   no signatures. Page 1 is the quotation, page 2 what the customer gets, page 3 the terms and conditions.

   This file only draws on the contexts it is given, so it also runs outside a browser. A different
   quotation (other options, other payment modes, another scheme) is a new file like this one, built from
   the same parts in pdfParts.ts. All figures come from app/lib/quotation.ts, the payment details from
   app/lib/payment.ts. */

import { COMPANY_BANK_DETAILS } from "../payment";
import { QUOTATION_TERMS_TABLE, quotationTermsClauses } from "./quotationTerms";
import {
  BANK_LOAN_TENURE,
  DISCOM_SHEET_OPTIONS,
  FLOOR_SHEET_OPTIONS,
  HEIGHT_SHEET_OPTIONS,
  NBFC_LOAN_TENURE,
  QUOTATION_VALIDITY_DAYS,
  computeQuotationNumbers,
  fmtNum,
  optionCharge,
  type PaymentMode,
  type QuotationFormData,
} from "../quotation";
import {
  AmountBlock,
  CheckList,
  DataTable,
  DocHeader,
  FieldRows,
  FootLine,
  KeyValueTable,
  OptionBox,
  PageHeader,
  PaymentDetails,
  SideBySide,
  StatBand,
  TermsBlock,
  TermsClauses,
  TotalRow,
  finishPage,
  gap,
  newDoc,
  type AmountRow,
  type LogoImage,
} from "./pdfParts";

export type Quotation218Input = {
  data: QuotationFormData;
  paymentMode: PaymentMode | null;
  /** The quote number the CRM issued, or null: then it is left out. The website never makes one. */
  quoteNo: string | null;
  quoteDate: string;
  /** The Solarium logo, or null when it could not be loaded. */
  logo: LogoImage | null;
  /** Solarium's payment QR, or null when it could not be loaded. */
  qr: LogoImage | null;
};

const rupees = (amount: number) => `₹${fmtNum(amount)}`;

/** The value of the structure's row in the table of page 2: the height chosen, or "As per site". */
function structureQty(height: string) {
  const metres = /^(\d+(?:\.\d+)?) m$/.exec(height);
  return metres ? `Height of ${metres[1]} mtr.` : "As per site";
}

/** Page 1: the quotation. */
function drawPage1(ctx: CanvasRenderingContext2D, input: Quotation218Input) {
  const { data, quoteNo, quoteDate, logo, qr } = input;
  // The figures of the chosen category (General when none is chosen).
  const calc = computeQuotationNumbers(data.floor, data.structureHeight, data.discom, data.category);
  const mode: PaymentMode = input.paymentMode ?? "cash";
  const doc = newDoc(ctx);

  DocHeader(doc, {
    logo,
    fallbackName: "Solarium",
    scheme: ["PM Surya Ghar:", "Muft Bijli Yojana"],
    title: "2.18 kW system quotation",
    refs: [],
  });
  gap(doc);

  FieldRows(doc, [
    [
      { label: "Name", value: data.name, span: 2 },
      { label: "Mobile", value: data.mobile, span: 1 },
    ],
    [
      { label: "PIN code", value: data.pincode },
      { label: "Category", value: data.category === "sc-st" ? "SC / ST" : "General" },
      { label: "DISCOM", value: data.discom },
    ],
    [
      ...(quoteNo ? [{ label: "Quote no.", value: quoteNo }] : []),
      { label: "Date", value: quoteDate },
      { label: `Valid for ${QUOTATION_VALIDITY_DAYS} days`, value: "", plain: true },
    ],
  ]);
  gap(doc);

  SideBySide(doc, [
    {
      weight: 205,
      draw: (part) =>
        OptionBox(part, {
          title: "1 · Floor (cable)",
          note: "G+1 included",
          columns: 1,
          options: FLOOR_SHEET_OPTIONS.map((option) => ({
            label: option.label,
            price: option.displayPrice,
            ticked: data.floor === option.label,
            included: option.isIncluded,
          })),
        }),
    },
    {
      weight: 295,
      draw: (part) =>
        OptionBox(part, {
          title: "2 · Front-leg structure height",
          note: "0.5 m incl.",
          columns: 1,
          options: HEIGHT_SHEET_OPTIONS.map((option) => ({
            label: option.label,
            price: option.displayPrice,
            ticked: data.structureHeight === option.label,
            included: option.isIncluded,
          })),
        }),
    },
    {
      weight: 206,
      draw: (part) =>
        OptionBox(part, {
          title: "3 · Meter charges",
          note: "by DISCOM",
          columns: 1,
          options: DISCOM_SHEET_OPTIONS.map((option) => ({
            label: option.label,
            price: option.displayPrice,
            ticked: data.discom === option.label,
          })),
        }),
    },
  ]);
  gap(doc);

  // The price in three blocks: what is paid, what comes back, and the effective cost.
  SideBySide(doc, [
    {
      weight: 380,
      draw: (part) =>
        AmountBlock(part, {
          title: "What you pay",
          rows: [
            // SC / ST has no system price and discount yet: its block starts with the standard system.
            ...(calc.systemPrice !== null && calc.specialDiscount !== null
              ? [
                  { label: "System price 2.18 kW", amount: rupees(calc.systemPrice) },
                  { label: "Special discount", amount: `− ${rupees(calc.specialDiscount)}`, tone: "less" as const },
                ]
              : []),
            { label: "Standard system", amount: rupees(calc.standardPrice), tone: "strong" },
            { label: `(1) Floor, ${data.floor}`, amount: optionCharge(FLOOR_SHEET_OPTIONS.find((o) => o.label === data.floor)) },
            {
              label: `(2) Structure height, ${data.structureHeight}`,
              amount: optionCharge(HEIGHT_SHEET_OPTIONS.find((o) => o.label === data.structureHeight)),
            },
            { label: `(3) Meter charges, ${data.discom}`, amount: optionCharge(DISCOM_SHEET_OPTIONS.find((o) => o.label === data.discom)) },
            {
              label: "Upfront payment (including 5-year solar system insurance)",
              note: `${rupees(calc.standardPrice)} + (1) + (2) + (3)`,
              amount: rupees(calc.finalPrice),
              tone: "strong",
            },
          ],
        }),
    },
    {
      weight: 326,
      draw: (part) => {
        AmountBlock(part, {
          title: "What comes back to your bank account",
          positive: true,
          rows: [
            { label: "Central Govt subsidy (credited later)", amount: rupees(calc.centralSubsidy) },
            { label: "Gujarat Govt subsidy (credited later)", amount: rupees(calc.gujaratSubsidy) },
            { label: "Total subsidy", amount: rupees(calc.totalSubsidy), tone: "strong" },
          ],
          footnote: "100% subsidy credited to bank *First 3 lakh households",
        });
        gap(part);
        TotalRow(part, { label: "Effective cost after subsidy*", note: "(1) + (2) + (3)", amount: rupees(calc.effectiveCost) });
      },
    },
  ]);
  gap(doc);

  const terms: Record<PaymentMode, { mode: string; rows: AmountRow[]; total: { label: string; note: string; amount: string; amountNote?: string } }> = {
    cash: {
      mode: "Cheque / NEFT / IMPS / UPI / RTGS",
      rows: [
        { label: "Before dispatch", note: "100% of the upfront payment", amount: rupees(calc.cash.beforeDispatch) },
      ],
      total: { label: "Net cost after subsidy*", note: "(1)+(2)+(3)", amount: rupees(calc.cash.netAfterSubsidy) },
    },
    bank: {
      mode: "Nationalized bank loan",
      rows: [
        { label: "Down payment 10%", note: "10% of final price", amount: rupees(calc.bank.downPayment) },
        { label: "Loan amount 90%", note: "90% of final price", amount: rupees(calc.bank.loanAmount) },
        { label: "Loan tenure", amount: BANK_LOAN_TENURE },
      ],
      total: { label: "Net cost after subsidy*", note: "(1)+(2)+(3)", amount: rupees(calc.bank.netAfterSubsidy), amountNote: "+ interest" },
    },
    nbfc: {
      mode: "NBFC loan",
      rows: [
        { label: "Down payment 0%", amount: "₹0" },
        { label: "Loan amount 100%", note: "100% of final price", amount: rupees(calc.nbfc.loanAmount) },
        { label: "Loan tenure", amount: NBFC_LOAN_TENURE },
      ],
      total: { label: "Net cost after subsidy*", note: "(1)+(2)+(3)", amount: rupees(calc.nbfc.netAfterSubsidy), amountNote: "+ interest" },
    },
  };
  TermsBlock(doc, {
    title: "Payment mode & terms",
    ...terms[mode],
    footnote: "*After the subsidy is credited to your bank account. Subject to eligibility and scheme terms.",
  });
  gap(doc);

  PaymentDetails(doc, {
    qr,
    qrCaption: "Payment QR",
    title: "Company bank details",
    rows: COMPANY_BANK_DETAILS,
    note: "Please pay only after Solarium has confirmed your order.",
  });

  FootLine(doc, "This is a digitally generated quotation. It needs no signature.");
  finishPage(doc);
  return doc.y;
}

/** Page 2: what the customer gets. */
function drawPage2(ctx: CanvasRenderingContext2D, input: Quotation218Input) {
  const { data, quoteNo, logo } = input;
  const doc = newDoc(ctx);

  PageHeader(doc, {
    logo,
    fallbackName: "Solarium",
    title: "What you get with your 2.18 kW system",
    refs: quoteNo ? [{ label: "Quote no.", value: quoteNo }] : [],
  });
  gap(doc);

  DataTable(doc, {
    columns: [
      { label: "Description", weight: 190 },
      { label: "Specification", weight: 200 },
      { label: "Qty", weight: 106 },
      { label: "Brand", weight: 150 },
      { label: "Warranty", weight: 84 },
    ],
    rows: [
      ["Smart Solar PV Modules", "Bifacial P Type - 545 WP", "4", "STT", "30 Years"],
      ["Solar Inverter", "1 Phase - 2.3KW", "1", "STT", "10 Years"],
      ["ACDB/DCDB", "As per MNRE Guidelines", "1", "Eaton / HPL / CNS / L&T", "5 Years"],
      [
        "Solar Structure",
        "As per MNRE standards (Hot Dip GI with premium hardware)",
        structureQty(data.structureHeight),
        "Solarium Trusted Technology",
        "",
      ],
      ["MC4 Connector", "As per MNRE Guidelines", "2 Set", "DhaSh PV", ""],
      ["Earthing Rod/Bag/Lightning Arrestor", "Copper Coated 14 mm (01 mtr)", "1 Set", "iTorrent", ""],
      ["PVC Pipe and Fittings", "25 mm", "50 mtr", "Solarium Trusted Technology", ""],
      ["Red & Black DC Cables", "CU 1 Core 4 SQ MM", "20 mtr", "Polycab/Johnson", ""],
      ["AC Cable", "CU 2 Core 4 SQ MM", "10 mtr.", "Polycab/Johnson", ""],
      ["Earthing Cable", "CU 1 Core 2.5 SQ MM", "25 mtr.", "Polycab/Johnson", ""],
      ["LA Earthing Cable", "Al 1 Core 16 SQ MM", "12 mtr.", "Genome/Johnson", ""],
      ["Ladder + Walkway", "As per MNRE Guidelines", "Not Included", "Solarium Trusted Technology", ""],
    ],
  });
  gap(doc, 16);

  CheckList(doc, {
    title: "Documents required",
    items: ["Electricity bill", "Bank passbook", "Aadhaar card", "PAN card", "House photo", "Rooftop photo"].map((label) => ({
      label,
      ticked: false,
    })),
  });

  finishPage(doc);
  return doc.y;
}

/** Page 3: Solarium's terms and conditions, word for word, with the meter charge and the validity of this
    quotation filled in, then the band of four figures that closes the document. */
function drawPage3(ctx: CanvasRenderingContext2D, input: Quotation218Input) {
  const { data, quoteNo, logo } = input;
  const calc = computeQuotationNumbers(data.floor, data.structureHeight, data.discom, data.category);
  const doc = newDoc(ctx);

  PageHeader(doc, {
    logo,
    fallbackName: "Solarium",
    title: "Terms and conditions",
    refs: quoteNo ? [{ label: "Quote no.", value: quoteNo }] : [],
  });
  gap(doc, 16);

  TermsClauses(doc, {
    clauses: quotationTermsClauses({ meterCharges: fmtNum(calc.meterCost), validityDays: String(QUOTATION_VALIDITY_DAYS) }),
  });
  gap(doc, 16);

  KeyValueTable(doc, { rows: QUOTATION_TERMS_TABLE });
  gap(doc, 16);

  StatBand(doc, {
    stats: [
      { value: "25,000+", caption: "homes solarised" },
      { value: "Since 2018", caption: "in rooftop solar" },
      { value: "BSE listed", caption: "company" },
      { value: "Free 5-year", caption: "solar insurance" },
    ],
  });

  finishPage(doc);
  return doc.y;
}

/** The pages of the quotation, in order. Each draws on a context already scaled to the page's own units and
    returns where its last part ended. */
export const QUOTATION_218_PAGES = [drawPage1, drawPage2, drawPage3] as const;
