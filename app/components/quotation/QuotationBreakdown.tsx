"use client";

import { inr } from "../../lib/content";
import {
  BANK_LOAN_TENURE,
  DISCOM_SHEET_OPTIONS,
  FLOOR_SHEET_OPTIONS,
  HEIGHT_SHEET_OPTIONS,
  NBFC_LOAN_TENURE,
  fmtNum,
  optionCharge,
  type PaymentMode,
  type computeQuotationNumbers,
} from "../../lib/quotation";
import ChoiceCard from "../ui/ChoiceCard";
import PriceTable, { type PriceRow } from "../ui/PriceTable";

const MODES: { mode: PaymentMode; title: string }[] = [
  { mode: "cash", title: "Cheque / NEFT / IMPS / UPI / RTGS" },
  { mode: "bank", title: "Nationalized bank loan" },
  { mode: "nbfc", title: "NBFC loan" },
];

type Props = {
  /** The figures of the chosen category and options (`computeQuotationNumbers`). */
  calc: ReturnType<typeof computeQuotationNumbers>;
  floor: string;
  structureHeight: string;
  /** The chosen DISCOM, or "" while none is chosen: its row then asks for the choice. */
  discom: string;
  /** The chosen payment mode. With none, no mode is marked and no terms are shown. */
  paymentMode: PaymentMode | null;
  onPaymentMode: (mode: PaymentMode) => void;
  /** Starts the ids of the headings, so two quotations on one page would not share them. */
  idPrefix?: string;
};

/**
 * The price of a quotation in three blocks (what is paid, what comes back, what it costs in the end), and
 * the payment modes with their terms. The quotation sheet and the order page both show it. It renders its
 * blocks side by side, without a wrapper, so the place that uses it sets the spacing.
 *
 * Its labels are English in both languages, as in the PDF.
 */
export default function QuotationBreakdown({ calc, floor, structureHeight, discom, paymentMode, onPaymentMode, idPrefix = "q" }: Props) {
  const rupees = (amount: number) => `₹${fmtNum(amount)}`;
  // A loan's net cost: the amount, and the words that the lender's interest comes on top. No interest figure.
  const plusInterest = (amount: number) => (
    <>
      {rupees(amount)} <span className="pt-plus">+ interest</span>
    </>
  );

  // What the visitor pays: the system, the discount, the three extras, and the upfront sum. The figures are
  // the chosen category's. SC / ST has no system price and discount yet, so its block starts with the standard
  // system.
  const breakdown: PriceRow[] =
    calc.systemPrice !== null && calc.specialDiscount !== null
      ? [
          { label: "System price 2.18 kW", value: inr(calc.systemPrice) },
          { label: "Special discount", value: `− ${inr(calc.specialDiscount)}`, kind: "less" },
        ]
      : [];
  const payRows: PriceRow[] = [
    ...breakdown,
    { label: "Standard system", value: inr(calc.standardPrice), kind: "sum" },
    { label: `(1) Floor, ${floor}`, value: optionCharge(FLOOR_SHEET_OPTIONS.find((o) => o.label === floor)) },
    {
      label: `(2) Structure height, ${structureHeight}`,
      value: optionCharge(HEIGHT_SHEET_OPTIONS.find((o) => o.label === structureHeight)),
    },
    discom
      ? { label: `(3) Meter charges, ${discom}`, value: optionCharge(DISCOM_SHEET_OPTIONS.find((o) => o.label === discom)) }
      : { label: "(3) Meter charges", value: "Choose your DISCOM" },
    {
      label: "Upfront payment (including 5-year solar system insurance)",
      note: `${inr(calc.standardPrice)} + (1) + (2) + (3)`,
      value: rupees(calc.finalPrice),
      kind: "sum",
    },
  ];

  // What comes back: the two subsidies and their total.
  const backRows: PriceRow[] = [
    { label: "Central Govt subsidy (credited later)", value: inr(calc.centralSubsidy) },
    { label: "Gujarat Govt subsidy (credited later)", value: inr(calc.gujaratSubsidy) },
    { label: "Total subsidy", value: inr(calc.totalSubsidy), kind: "sum" },
  ];

  const termRows: Record<PaymentMode, PriceRow[]> = {
    cash: [
      { label: "Before dispatch", note: "100% of the upfront payment", value: rupees(calc.cash.beforeDispatch) },
      { label: "Net cost after subsidy*", note: "(1)+(2)+(3)", value: rupees(calc.cash.netAfterSubsidy), kind: "total" },
    ],
    bank: [
      { label: "Down payment 10%", note: "10% of final price", value: rupees(calc.bank.downPayment) },
      { label: "Loan amount 90%", note: "90% of final price", value: rupees(calc.bank.loanAmount) },
      { label: "Loan tenure", value: BANK_LOAN_TENURE },
      { label: "Net cost after subsidy*", note: "(1)+(2)+(3)", value: plusInterest(calc.bank.netAfterSubsidy), kind: "total" },
    ],
    nbfc: [
      { label: "Down payment 0%", value: "₹0" },
      { label: "Loan amount 100%", note: "100% of final price", value: rupees(calc.nbfc.loanAmount) },
      { label: "Loan tenure", value: NBFC_LOAN_TENURE },
      { label: "Net cost after subsidy*", note: "(1)+(2)+(3)", value: plusInterest(calc.nbfc.netAfterSubsidy), kind: "total" },
    ],
  };

  return (
    <>
      {/* The price in three blocks: what is paid, what comes back, and what it costs in the end. */}
      <section className="pt-block" aria-labelledby={`${idPrefix}-block-pay`}>
        <h4 id={`${idPrefix}-block-pay`}>What you pay</h4>
        <PriceTable rows={payRows} />
      </section>
      <section className="pt-block is-positive" aria-labelledby={`${idPrefix}-block-back`}>
        <h4 id={`${idPrefix}-block-back`}>What comes back to your bank account</h4>
        <PriceTable rows={backRows} />
        <small className="pt-block-note">100% subsidy credited to bank *First 3 lakh households</small>
      </section>
      <PriceTable
        className="is-effective"
        rows={[
          {
            label: "Effective cost after subsidy*",
            note: "(1) + (2) + (3)",
            value: rupees(calc.effectiveCost),
            kind: "total",
          },
        ]}
      />

      <div className="q-pay">
        <h4 id={`${idPrefix}-pay-title`}>Payment mode &amp; terms</h4>
        <div className="q-modes" role="group" aria-labelledby={`${idPrefix}-pay-title`}>
          {MODES.map((item) => (
            <ChoiceCard key={item.mode} title={item.title} on={paymentMode === item.mode} onSelect={() => onPaymentMode(item.mode)} />
          ))}
        </div>
        {paymentMode && <PriceTable rows={termRows[paymentMode]} />}
        <small className="fine">*After the subsidy is credited to your bank account. Subject to eligibility and scheme terms.</small>
      </div>
    </>
  );
}
