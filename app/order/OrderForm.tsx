"use client";

import { ArrowLeft, Download } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Footer from "../components/Footer";
import Header from "../components/Header";
import TestModeBar from "../components/TestModeBar";
import QuotationBreakdown from "../components/quotation/QuotationBreakdown";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import { Field, Input, Select } from "../components/ui/Field";
import FileUpload from "../components/ui/FileUpload";
import ResultScreen from "../components/ui/ResultScreen";
import SegmentedControl from "../components/ui/SegmentedControl";
import { cx } from "../components/ui/cx";
import { WHATSAPP_LINK, whatsappUrl } from "../lib/content";
import { IMAGE_TYPES, checkFile, fileType } from "../lib/fileChecks";
import { useLanguage } from "../lib/language";
import {
  buildMeta,
  isConfirmed,
  newSubmissionId,
  postJson,
  rememberedVisitorPhone,
  rememberedVisitorPincode,
  pageSource,
  type PostResult,
} from "../lib/leadClient";
import {
  campaignView,
  fetchCampaign,
  type CampaignAnswer,
  type CampaignDocKind,
  type CampaignMark,
  type CampaignQuestion,
  type DocRule,
} from "../lib/campaign";
import {
  DISCOM_OPTIONS,
  FLOOR_OPTIONS,
  PAYMENT_MODE_VALUES,
  PINCODE_PATTERN,
  QUOTE_NO_PATTERN,
  STRUCTURE_HEIGHT_OPTIONS,
  computeQuotationNumbers,
  quotationDate,
  type OrderDocumentKey,
  type PaymentMode,
  type QuotationFormData,
} from "../lib/quotation";
import { generateQuotationPdfBlob } from "../lib/quotationPdf";

/* The page shows English and Gujarati together, as Solarium's own order form does: the English words, and the
   Gujarati words in a line of their own under them. Where only plain text fits (an option of a list, an error,
   a name for screen readers), `both` joins the two. The price blocks stay in English, as in the PDF. */
type Words = { en: string; gu: string };
const both = (words: Words) => `${words.en} / ${words.gu}`;

/** English, then Gujarati in its own line. `star` marks a required field, after the English words. */
function Bi({ words, star }: { words: Words; star?: boolean }) {
  return (
    <>
      {words.en}
      {star && <span className="req"> *</span>}
      {words.gu && (
        <span className="bi-gu" lang="gu">
          {words.gu}
        </span>
      )}
    </>
  );
}

/* An order has a price, so the page offers the options that have one. The others ("Our team will contact you")
   stay with the quotation, where the team calls back. */
const FLOORS = FLOOR_OPTIONS.filter((option) => !("custom" in option));
const HEIGHTS = STRUCTURE_HEIGHT_OPTIONS.filter((option) => !("custom" in option));

/* The DISCOMs in the order of Solarium's order form, with their names in Gujarati letters from that form. */
const DISCOM_GU = new Map<string, string>([
  ["PGVCL", "પીજીવીસીએલ"],
  ["UGVCL", "યુજીવીસીએલ"],
  ["MGVCL", "એમજીવીસીએલ"],
  ["DGVCL", "ડીજીવીસીએલ"],
  ["Torrent Power", "ટોરેન્ટ"],
]);
/* In the list, Torrent Power is "Torrent", as in the form: the line then fits a phone's width. */
const discomListName = (label: string) => (label === "Torrent Power" ? "Torrent" : label);
const DISCOM_ORDER = [...DISCOM_GU.keys()];
const DISCOMS = DISCOM_OPTIONS.filter((option) => !("custom" in option)).sort(
  (a, b) => DISCOM_ORDER.indexOf(a.label) - DISCOM_ORDER.indexOf(b.label)
);

/* A floor choice is shown as Solarium's order form shows it: by the number of floors of the house, with a
   picture. The first choice is the quotation's G+1, the fourth its G+4; the quotation and the CRM keep those names. */
const FLOOR_NAMES: Words[] = [
  { en: "1 floor", gu: "૧ માળ" },
  { en: "2 floors", gu: "૨ માળ" },
  { en: "3 floors", gu: "૩ માળ" },
  { en: "4 floors", gu: "૪ માળ" },
];
const INCLUDED: Words = { en: "Included", gu: "સમાવિષ્ટ" };

/** A house of one to four floors with the panels on its roof: the picture of a floor choice. It is drawn in
    lines, and the page's styles give it its colours. */
function FloorArt({ floors }: { floors: number }) {
  const storey = 15;
  const ground = 92;
  const top = ground - floors * storey;
  const tops = Array.from({ length: floors }, (_, index) => ground - (index + 1) * storey);
  return (
    <svg className="floor-art" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
      <line className="fa-ground" x1="12" y1={ground} x2="108" y2={ground} />
      <polygon className="fa-side" points={`82,${top} 96,${top - 7} 96,${ground - 7} 82,${ground}`} />
      <rect className="fa-front" x="30" y={top} width="52" height={floors * storey} />
      <polygon className="fa-roof" points={`30,${top} 44,${top - 7} 96,${top - 7} 82,${top}`} />
      {tops.map((y, index) => (
        <g key={y}>
          {index < floors - 1 && <line className="fa-line" x1="30" y1={y} x2="82" y2={y} />}
          {index < floors - 1 && <line className="fa-line" x1="82" y1={y} x2="96" y2={y - 7} />}
          <rect className="fa-window" x="37" y={y + 4.5} width="8" height="6" />
          <rect className="fa-window" x="67" y={y + 4.5} width="8" height="6" />
        </g>
      ))}
      <rect className="fa-door" x="52.5" y={ground - 10} width="7" height="10" />
      {/* The panels, tilted on their legs. */}
      <line className="fa-line" x1="48" y1={top - 3.5} x2="48" y2={top - 8} />
      <line className="fa-line" x1="80" y1={top - 4.5} x2="80" y2={top - 15} />
      <polygon className="fa-panel" points={`40,${top - 8} 72,${top - 8} 86,${top - 17} 54,${top - 17}`} />
      <line className="fa-cell" x1="56" y1={top - 8} x2="70" y2={top - 17} />
      <line className="fa-cell" x1="47" y1={top - 12.5} x2="79" y2={top - 12.5} />
    </svg>
  );
}

const PHOTO_OR_PDF = `${IMAGE_TYPES},application/pdf`;
const ORDER_PDF_TYPE = "order-pdf";
const REFERRAL_MAX = 40;

/* The seven documents of an order, in page order: in two columns the bill stands beside the bank proof, whose
   names have to match, and the two sides of the Aadhaar card beside each other. The key is the id of the file box. `docType` is the CRM's
   kind for the file, and `tick` the line of the PDF's "Documents received" that the file counts for. The names
   are those of Solarium's order form. Which are required, which are not, and which are not asked for comes from
   the form's rules (`app/lib/campaign.ts`): on the site's own page only the light bill and the bank proof are
   required (Solarium, 5 Dec). Only a required document carries a star: the page never calls a document optional,
   so that a visitor does not skip it on that word. */
type DocKey = "orderBill" | "orderBank" | "orderAadhaarFront" | "orderAadhaarBack" | "orderPan" | "orderHouse" | "orderRoof";

const DOCS: Record<DocKey, { docType: CampaignDocKind; accept: string; en: string; gu: string; tick: OrderDocumentKey }> = {
  orderBill: { docType: "electricity-bill", accept: PHOTO_OR_PDF, en: "Light bill (latest)", gu: "લાઇટ બિલ (સૌથી નવું)", tick: "bill" },
  orderBank: {
    docType: "bank-proof",
    accept: PHOTO_OR_PDF,
    en: "Cancelled cheque or passbook, first page",
    gu: "કેન્સલ ચેક / પાસબુક (પહેલું પાનું)",
    tick: "bank",
  },
  orderAadhaarFront: { docType: "aadhaar-front", accept: IMAGE_TYPES, en: "Aadhaar card, front", gu: "આધાર કાર્ડ, આગળની બાજુ", tick: "aadhaar" },
  orderAadhaarBack: { docType: "aadhaar-back", accept: IMAGE_TYPES, en: "Aadhaar card, back", gu: "આધાર કાર્ડ, પાછળની બાજુ", tick: "aadhaar" },
  orderPan: { docType: "pan", accept: IMAGE_TYPES, en: "PAN card", gu: "પાન કાર્ડ", tick: "pan" },
  orderHouse: {
    docType: "house-photo",
    accept: IMAGE_TYPES,
    en: "House photo (all floors visible)",
    gu: "ઘરનો ફોટો (બધા માળ દેખાય તે રીતે)",
    tick: "house",
  },
  orderRoof: { docType: "rooftop-photo", accept: IMAGE_TYPES, en: "Roof photo (geotagged)", gu: "છતનો ફોટો (જીઓટેગ સાથે)", tick: "roof" },
};
const DOC_KEYS = Object.keys(DOCS) as DocKey[];

type FileState = Record<DocKey, File | null>;
const NO_FILES: FileState = {
  orderBill: null,
  orderBank: null,
  orderAadhaarFront: null,
  orderAadhaarBack: null,
  orderPan: null,
  orderHouse: null,
  orderRoof: null,
};

type FieldKey =
  | "orderDiscom"
  | "orderPayment"
  | "orderName"
  | "orderPhone"
  | "orderPincode"
  | "orderVillage"
  | "orderEmail"
  | DocKey
  | "orderReferralName"
  | "orderReferralNumber"
  | QuestionKey;
/** The field of a campaign's question: its id on the page. */
type QuestionKey = `orderQ-${string}`;
const questionField = (question: CampaignQuestion): QuestionKey => `orderQ-${question.key}`;
type FieldErrors = Partial<Record<FieldKey, string>>;
type UploadedDoc = { doc_type: string; path: string; file_name: string };
type SubmitError = { kind: "general" | "rate"; detail?: string };
/* What the submit button says while it works: the quotation, the files one by one, the PDF, the order. */
type Phase = { step: "quote" | "pdf" | "order" } | { step: "upload"; current: number; total: number };
type Result = {
  phone: string;
  quoteNo: string | null;
  missing: DocKey[];
  devSkipped: boolean;
  testOk: boolean;
  /** What the order's PDF is made from, and the PDF itself when it was made during the submit. */
  pdf: { data: QuotationFormData; paymentMode: PaymentMode; received: OrderDocumentKey[]; mark: CampaignMark | null; blob: Blob | null };
};

/* The fields in page order, with the campaign's questions after the email address, and the element that takes
   the focus for each. */
const fieldOrder = (questions: CampaignQuestion[]): FieldKey[] => [
  "orderDiscom",
  "orderPayment",
  "orderName",
  "orderPhone",
  "orderPincode",
  "orderVillage",
  "orderEmail",
  ...questions.map(questionField),
  ...DOC_KEYS,
  "orderReferralName",
  "orderReferralNumber",
];
const REFERRAL_NAME_MAX = 120;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VILLAGE_MAX = 80;
const EMAIL_MAX = 200;
const focusId = (key: FieldKey) => (key === "orderPayment" ? "order-pay-title" : key in DOCS ? `${key}-zone` : key);

/** The control that shows the error of a contract field path. `answered` are the questions whose answers were
    sent, in the order of `order.campaign_answers`. */
function fieldOf(path: string, answered: CampaignQuestion[]): FieldKey | null {
  const answer = /^order\.campaign_answers\.(\d+)/.exec(path);
  if (answer) {
    const question = answered[Number(answer[1])];
    return question ? questionField(question) : null;
  }
  if (path === "customer.name") return "orderName";
  if (path === "customer.phone") return "orderPhone";
  if (path === "customer.pincode") return "orderPincode";
  // The village goes to the CRM as the customer's address.
  if (path === "customer.address") return "orderVillage";
  if (path === "customer.email") return "orderEmail";
  if (path === "referral.name") return "orderReferralName";
  if (path === "referral.code" || path === "referral.phone") return "orderReferralNumber";
  if (path === "quotation.discom" || path === "order.discom") return "orderDiscom";
  if (path === "quotation.payment_mode") return "orderPayment";
  return null;
}

/** Ten digits after removing everything else and a leading 91 country code. */
function cleanPhone(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return digits;
}

/** A mobile number as five digits, a space, five digits. */
function spacedPhone(digits: string) {
  return `${digits.slice(0, 5)} ${digits.slice(5)}`;
}

/* A referral number from the link (`?ref=`) and the campaign source of the page's address, read like test mode is read. */
const subscribe = () => () => {};
function referralFromLink() {
  return (new URLSearchParams(window.location.search).get("ref") ?? "").trim().slice(0, REFERRAL_MAX);
}

/** Scrolls the first field with an error to the middle of the screen and focuses it. */
function showFirst(errors: FieldErrors, questions: CampaignQuestion[]) {
  const first = fieldOrder(questions).find((key) => errors[key]);
  if (!first) return;
  // A chosen file shows its row instead of the zone: then its label is scrolled to.
  const element = document.getElementById(focusId(first)) ?? document.getElementById(`${first}-label`);
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
  element?.focus();
}

/** Hands a PDF to the browser as a download. */
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const pdfName = (name: string) => `Solarium-Order-2.18kW-${(name || "Customer").trim().replace(/[^a-zA-Z0-9_-]+/g, "-")}.pdf`;

/* The words of the page, each in both languages. Those that Solarium's order form has are its own words. */
const W = {
  back: { en: "Back to home", gu: "મુખ્ય પૃષ્ઠ પર પાછા જાઓ" },
  // "2.18 kW" never breaks across two lines: a no-break space stands between the figure and the unit.
  title: { en: "Create your 2.18\u00a0kW Order", gu: "તમારો 2.18\u00a0kW ઓર્ડર બનાવો" },
  intro: {
    en: "Choose your system, see your quotation and send your documents on one page.",
    gu: "એક જ પેજ પર તમારી સિસ્ટમ પસંદ કરો, તમારું ક્વોટેશન જુઓ અને તમારા દસ્તાવેજો મોકલો.",
  },
  system: { en: "Your system", gu: "તમારી સિસ્ટમ" },
  systemNote: {
    en: "Choose what fits your home. The quotation below follows your choices.",
    gu: "તમારા ઘર મુજબ પસંદ કરો. નીચેનું ક્વોટેશન તમારી પસંદગી મુજબ બદલાય છે.",
  },
  category: { en: "Your category", gu: "તમારી શ્રેણી" },
  floor: { en: "Floor (cable)", gu: "તમારા ઘરમાં કેટલા માળ છે?" },
  height: { en: "Front leg structure height", gu: "સ્ટ્રક્ચરની ઊંચાઈ" },
  discom: { en: "DISCOM", gu: "તમારી વીજ કંપની (DISCOM)" },
  chooseDiscom: { en: "Choose your DISCOM", gu: "તમારી DISCOM પસંદ કરો" },
  // The first line of the DISCOM list: short, so it fits a phone's width. The label above names the list.
  select: { en: "Select", gu: "પસંદ કરો" },
  quotation: { en: "Your quotation", gu: "તમારું ક્વોટેશન" },
  choosePayment: { en: "Choose your payment mode", gu: "તમારી ચુકવણીની રીત પસંદ કરો" },
  details: { en: "Your details", gu: "તમારી વિગતો" },
  name: { en: "Name of customer (as per electricity bill)", gu: "ગ્રાહકનું નામ (લાઇટ બિલ પ્રમાણે)" },
  nameHelp: { en: "As per your current light bill.", gu: "હાલના લાઇટ બિલમાં છે તે પ્રમાણે લખો." },
  nameError: { en: "Enter your full name", gu: "તમારું પૂરું નામ દાખલ કરો" },
  phone: { en: "Contact no.", gu: "મોબાઇલ નંબર" },
  phoneHelp: { en: "10 digit valid mobile number.", gu: "10 અંકનો સાચો મોબાઇલ નંબર." },
  phoneError: { en: "Enter a 10-digit number", gu: "10 અંકનો મોબાઇલ નંબર દાખલ કરો" },
  pincode: { en: "PIN code", gu: "પિનકોડ" },
  pincodeHelp: { en: "As per your current light bill.", gu: "હાલના લાઇટ બિલમાં છે તે પ્રમાણે." },
  pincodeError: { en: "Enter all 6 digits of your PIN code", gu: "તમારા પિનકોડના બધા 6 અંક દાખલ કરો" },
  village: { en: "City/Village name", gu: "શહેર/ગામનું નામ" },
  villageError: { en: "Enter the name of your city or village", gu: "તમારા શહેર અથવા ગામનું નામ દાખલ કરો" },
  email: { en: "Customer email ID (optional)", gu: "ગ્રાહકનું ઇમેઇલ આઈડી (વૈકલ્પિક)" },
  // A campaign may ask for the email address. Then it is not called optional, and it carries a star.
  emailRequired: { en: "Customer email ID", gu: "ગ્રાહકનું ઇમેઇલ આઈડી" },
  emailError: { en: "Enter a valid email address", gu: "સાચું ઇમેઇલ આઈડી દાખલ કરો" },
  documents: { en: "Your documents", gu: "તમારા દસ્તાવેજો" },
  documentsNote: {
    en: "Clear photos, up to 10 MB each. The light bill should be from the last 3 months. The bank account should be in the same name as your light bill.",
    gu: "સ્પષ્ટ ફોટા, દરેક 10 MB સુધી. લાઇટ બિલ છેલ્લા 3 મહિનાની અંદરનું હોવું જોઈએ. બેંક ખાતું તમારા લાઇટ બિલમાં છે તે જ નામે હોવું જોઈએ.",
  },
  // The same note where a campaign does not ask for the bank proof.
  documentsNoteNoBank: {
    en: "Clear photos, up to 10 MB each. The light bill should be from the last 3 months.",
    gu: "સ્પષ્ટ ફોટા, દરેક 10 MB સુધી. લાઇટ બિલ છેલ્લા 3 મહિનાની અંદરનું હોવું જોઈએ.",
  },
  yes: { en: "Yes", gu: "હા" },
  no: { en: "No", gu: "ના" },
  answerError: { en: "Answer this question", gu: "આ પ્રશ્નનો જવાબ આપો" },
  chooseError: { en: "Choose an answer", gu: "એક જવાબ પસંદ કરો" },
  referral: { en: "Referral", gu: "રેફરલ" },
  referralNote: {
    en: "If someone referred you to Solarium, such as a Solarium partner or a Solar Mitra, add their name and number.",
    gu: "જો કોઈએ તમને સોલેરિયમ વિશે કહ્યું હોય, જેમ કે સોલેરિયમ પાર્ટનર અથવા સોલર મિત્ર, તો તેમનું નામ અને નંબર ઉમેરો.",
  },
  referralName: { en: "Referral name", gu: "રેફરલ આપનારનું નામ" },
  referralNumber: { en: "Referral number", gu: "રેફરલ નંબર" },
  referralNumberHelp: { en: "Their mobile number or Solarium code.", gu: "તેમનો મોબાઇલ નંબર અથવા સોલેરિયમ કોડ." },
  photoOrPdf: { en: "Add a photo or PDF", gu: "ફોટો અથવા PDF ઉમેરો" },
  photo: { en: "Add a photo", gu: "ફોટો ઉમેરો" },
  upload: { en: "Click to upload", gu: "અપલોડ કરવા ક્લિક કરો" },
  remove: { en: "Remove", gu: "દૂર કરો" },
  submit: { en: "Submit order", gu: "ઓર્ડર સબમિટ કરો" },
  preparingQuote: { en: "Preparing your quotation…", gu: "તમારું ક્વોટેશન તૈયાર થઈ રહ્યું છે…" },
  preparingPdf: { en: "Preparing your order PDF…", gu: "તમારા ઓર્ડરની PDF તૈયાર થઈ રહી છે…" },
  sending: { en: "Submitting your order…", gu: "તમારો ઓર્ડર મોકલી રહ્યા છીએ…" },
  received: { en: "Order received", gu: "ઓર્ડર મળી ગયો" },
  download: { en: "Download your order (PDF)", gu: "તમારો ઓર્ડર ડાઉનલોડ કરો (PDF)" },
  documentsGreeting: { en: "My documents for my Solarium order", gu: "સોલેરિયમ ઓર્ડર માટે મારા દસ્તાવેજો" },
} satisfies Record<string, Words>;

/**
 * The order page: the choices of a quotation with its figures on the page, the visitor's details and the
 * seven documents of an order. On submit the quotation goes to the CRM first, which gives its quote number,
 * then the documents, then the order with that number: so every order says which quotation it was placed on.
 */
export default function OrderForm() {
  const { isGu } = useLanguage();
  const [category, setCategory] = useState<"general" | "sc-st">("general");
  const [floor, setFloor] = useState<string>(FLOORS[0].label);
  const [structureHeight, setStructureHeight] = useState<string>(HEIGHTS[0].label);
  // The DISCOM and the payment mode start empty: an order states them, it does not inherit them.
  const [discom, setDiscom] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode | null>(null);
  const [name, setName] = useState("");
  // A visitor who comes from the quotation has typed the mobile number and the PIN code there already.
  const [phone, setPhone] = useState(rememberedVisitorPhone);
  const [pincode, setPincode] = useState(rememberedVisitorPincode);
  const [village, setVillage] = useState("");
  const [email, setEmail] = useState("");
  const [files, setFiles] = useState<FileState>(NO_FILES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [phase, setPhase] = useState<Phase | null>(null);
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [website, setWebsite] = useState("");
  const referralLinked = useSyncExternalStore(subscribe, referralFromLink, () => "");
  // The campaign source of the page's address (`utm_source`), and the CRM's answer for it, null while awaited.
  const source = useSyncExternalStore(subscribe, pageSource, () => "");
  const [campaign, setCampaign] = useState<{ source: string; answer: CampaignAnswer } | null>(null);
  useEffect(() => {
    if (!source) return;
    let current = true;
    void fetchCampaign(source).then((answer) => {
      if (current) setCampaign({ source, answer });
    });
    return () => {
      current = false;
    };
  }, [source]);
  // What the form asks for, and the mark at the top of the page: the site's own page, unless the address carries
  // a campaign (`app/lib/campaign.ts`). Nobody else sees a campaign's mark.
  const { form, mark } = campaignView(source, campaign?.source === source ? campaign.answer : null);
  const docRule = (key: DocKey): DocRule => form.documents[DOCS[key].docType];
  const shownDocs = DOC_KEYS.filter((key) => docRule(key) !== "hidden");
  // The answers to the campaign's questions, by the question's key: what is sent (yes-no as "Yes" or "No", a
  // choice as its English words).
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // The referral, asked for at the end of the page unless the campaign leaves it out. The number starts as the
  // one the link carries (`?ref=`), until the visitor types.
  const askReferral = form.referral === "optional";
  const [referralName, setReferralName] = useState("");
  const [referralTyped, setReferralTyped] = useState<string | null>(null);
  const referral = askReferral ? (referralTyped ?? referralLinked) : referralLinked;

  // What is kept for a retry, so that nothing reaches the CRM twice: the quotation that was sent and its
  // number, the order's submission id while the chosen files stay the same, the files that arrived, the PDF.
  const quoteRef = useRef<{ key: string; id: string; confirmed: boolean; quoteNo: string | null; skipped: boolean } | null>(null);
  const orderIdRef = useRef<string | null>(null);
  const uploadedRef = useRef<Partial<Record<DocKey, UploadedDoc>>>({});
  const lastFilesRef = useRef<FileState | null>(null);
  const pdfRef = useRef<{ key: string; blob: Blob; doc: UploadedDoc | null } | null>(null);
  // The questions whose answers the last order carried, in their order there: for the CRM's field errors.
  const answeredRef = useRef<CampaignQuestion[]>([]);

  const submitting = phase !== null;
  const calc = computeQuotationNumbers(floor, structureHeight, discom, category);

  function clearError(key: FieldKey) {
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function validate() {
    const next: FieldErrors = {};
    if (!discom) next.orderDiscom = both(W.chooseDiscom);
    if (!paymentMode) next.orderPayment = both(W.choosePayment);
    if (name.trim().length < 2) next.orderName = both(W.nameError);
    if (cleanPhone(phone).length !== 10) next.orderPhone = both(W.phoneError);
    if (!PINCODE_PATTERN.test(pincode)) next.orderPincode = both(W.pincodeError);
    if (form.cityVillage === "required" && village.trim().length < 2) next.orderVillage = both(W.villageError);
    // The email address may be left out unless a campaign asks for it. One that is given has to be an address.
    if (form.email !== "hidden") {
      const typed = email.trim();
      if (typed ? !EMAIL_PATTERN.test(typed) : form.email === "required") next.orderEmail = both(W.emailError);
    }
    for (const question of form.questions) {
      if (question.required && !(answers[question.key] ?? "").trim()) {
        next[questionField(question)] = both(question.type === "text" ? W.answerError : W.chooseError);
      }
    }
    for (const key of shownDocs) {
      if (!files[key] && docRule(key) === "required") next[key] = both(DOCS[key].accept === PHOTO_OR_PDF ? W.photoOrPdf : W.photo);
    }
    setErrors(next);
    showFirst(next, form.questions);
    return Object.keys(next).length === 0;
  }

  /** Shows a 400 answer: messages under the matching controls, the rest as the general error. */
  function showInvalid(body: PostResult["body"]) {
    const message = typeof body?.message === "string" ? body.message : "";
    const fields =
      body && typeof body.fields === "object" && body.fields !== null ? (body.fields as Record<string, unknown>) : null;

    const next: FieldErrors = {};
    let unmatched = !fields || Object.keys(fields).length === 0;
    for (const [path, text] of Object.entries(fields ?? {})) {
      const key = fieldOf(path, answeredRef.current);
      if (key) next[key] = next[key] ?? String(text);
      else unmatched = true;
    }
    if (Object.keys(next).length) {
      setErrors(next);
      showFirst(next, form.questions);
    }
    if (unmatched) setSubmitError({ kind: "general", detail: message });
  }

  /** Stops the submit on an answer that did not confirm: its field errors, the rate limit, or the general error. */
  function showFailure(answer: PostResult) {
    if (answer.status === 400) showInvalid(answer.body);
    else if (answer.status === 429) setSubmitError({ kind: "rate" });
    else setSubmitError({ kind: "general" });
  }

  /** The visitor and the quotation they see, in the CRM's values: what the quotation sheet sends too. */
  function buildQuote(mode: PaymentMode) {
    const floorOpt = FLOORS.find((option) => option.label === floor);
    const heightOpt = HEIGHTS.find((option) => option.label === structureHeight);
    const discomOpt = DISCOMS.find((option) => option.label === discom);
    return {
      customer: { name: name.trim(), phone: cleanPhone(phone), pincode },
      quotation: {
        subsidy_category: category,
        discom: discomOpt?.crm,
        floor: floorOpt?.crm,
        structure_height: heightOpt?.crm,
        base_price: calc.standardPrice,
        floor_charge: calc.floorCost,
        height_charge: calc.heightCost,
        discom_charge: calc.meterCost,
        total: calc.finalPrice,
        subsidy_amount: calc.totalSubsidy,
        customer_pays: calc.effectiveCost,
        needs_callback: false,
        // As in every priced quotation: nothing is paid at booking.
        booking_amount: 0,
        payment_mode: PAYMENT_MODE_VALUES[mode],
      },
    };
  }

  /**
   * One-time upload links for some files of this order, and the storage they lead to. A 400 comes back as
   * `invalid`. Any other failure gives no links: the order then goes without those files.
   */
  async function uploadLinks(
    submissionId: string,
    items: { docType: string; file: Blob }[]
  ): Promise<{ invalid?: PostResult; send?: (index: number) => Promise<string | null> }> {
    const links = await postJson("/api/order/upload-links", {
      submission_id: submissionId,
      files: items.map((item) => ({ doc_type: item.docType, content_type: item.file.type, size: item.file.size })),
      website,
    });
    if (links.status === 400) return { invalid: links };

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const bucket = links.body?.bucket;
    const answered = Array.isArray(links.body?.files) ? (links.body.files as Record<string, unknown>[]) : [];
    if (!isConfirmed(links) || links.body?.status !== "ok" || typeof bucket !== "string" || !supabaseUrl || !publishableKey) {
      return {};
    }
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const supabase = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const storage = supabase.storage.from(bucket);
      // Each link names the position of its file in the request (`index`). Without one on every link,
      // links are matched by their own position.
      const byIndex = answered.length > 0 && answered.every((entry) => Number.isInteger(entry.index));
      const linkOf = (index: number) => (byIndex ? answered.find((entry) => entry.index === index) : answered[index]);
      /** Sends one file through its link, twice at most. Returns its path, or null when it did not arrive. */
      const send = async (index: number): Promise<string | null> => {
        const link = linkOf(index);
        const item = items[index];
        if (!link || link.doc_type !== item.docType || typeof link.path !== "string" || typeof link.token !== "string") return null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const { error } = await storage.uploadToSignedUrl(link.path, link.token, item.file, { contentType: item.file.type });
            if (!error) return link.path;
          } catch {
            // Tried once more, then the order goes without this file.
          }
        }
        return null;
      };
      return { send };
    } catch {
      return {};
    }
  }

  /** The message of a 400 from the upload links for the file at a position, or the answer's own message. */
  function uploadRefusal(body: PostResult["body"], index: number) {
    const fields = body && typeof body.fields === "object" && body.fields !== null ? (body.fields as Record<string, unknown>) : {};
    const own = Object.entries(fields).find(([path, text]) => path.startsWith(`files.${index}.`) && typeof text === "string" && text);
    return own ? String(own[1]) : null;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!validate() || !paymentMode) return;

    setSubmitError(null);
    try {
      /* 1. The quotation. The CRM answers with its quote number. The same quotation is not sent twice:
            a retry after a lost answer goes with the same id, and the CRM answers for the first one. */
      setPhase({ step: "quote" });
      const quote = buildQuote(paymentMode);
      const quoteKey = JSON.stringify(quote);
      const sent =
        quoteRef.current?.key === quoteKey
          ? quoteRef.current
          : { key: quoteKey, id: newSubmissionId(), confirmed: false, quoteNo: null as string | null, skipped: false };
      quoteRef.current = sent;
      if (!sent.confirmed) {
        const answer = await postJson("/api/quote", { submission_id: sent.id, ...quote, meta: buildMeta(), website });
        if (!isConfirmed(answer)) {
          showFailure(answer);
          return;
        }
        const issued = answer.body?.quote_no;
        sent.confirmed = true;
        sent.quoteNo = typeof issued === "string" && QUOTE_NO_PATTERN.test(issued) ? issued : null;
        sent.skipped = answer.body?.status === "skipped";
      }

      /* 2. The documents. A new order when this is the first attempt or the files changed since the last
            one; else the files that arrived before are not sent again. */
      const last = lastFilesRef.current;
      if (!orderIdRef.current || (last && DOC_KEYS.some((key) => last[key] !== files[key]))) {
        orderIdRef.current = newSubmissionId();
        uploadedRef.current = {};
        pdfRef.current = null;
      }
      lastFilesRef.current = files;
      const orderId = orderIdRef.current;

      // Only the documents the page asks for: a file chosen for one that a campaign's answer hid is not sent.
      const pending = shownDocs.filter((key) => files[key] && !uploadedRef.current[key]);
      if (pending.length) {
        setPhase({ step: "upload", current: 1, total: pending.length });
        const items = pending.map((key) => {
          const file = files[key] as File;
          // A file whose type the browser does not name goes with the type its ending implies.
          return { docType: DOCS[key].docType, file: file.type ? file : new File([file], file.name, { type: fileType(file) }) };
        });
        const links = await uploadLinks(orderId, items);
        if (links.invalid) {
          // A refused file is named under its own box. Without one, the answer's message is shown.
          const refused = links.invalid.body;
          const next: FieldErrors = {};
          pending.forEach((key, index) => {
            const refusal = uploadRefusal(refused, index);
            if (refusal) next[key] = refusal;
          });
          if (Object.keys(next).length) {
            setErrors(next);
            showFirst(next, form.questions);
          } else {
            showInvalid(refused);
          }
          return;
        }
        for (let index = 0; index < pending.length; index += 1) {
          setPhase({ step: "upload", current: index + 1, total: pending.length });
          const path = links.send ? await links.send(index) : null;
          const key = pending[index];
          if (path) uploadedRef.current[key] = { doc_type: DOCS[key].docType, path, file_name: (files[key] as File).name };
        }
      }
      const arrived = DOC_KEYS.filter((key) => uploadedRef.current[key]);
      // A document that was chosen and did not arrive. One that was left out (the PAN card) is not among them.
      const missing = shownDocs.filter((key) => files[key] && !uploadedRef.current[key]);
      // The Aadhaar card counts when both of its sides arrived.
      const bothSides = Boolean(uploadedRef.current.orderAadhaarFront && uploadedRef.current.orderAadhaarBack);
      const received = [...new Set(arrived.map((key) => DOCS[key].tick))].filter((tick) => tick !== "aadhaar" || bothSides);

      /* 3. The order's PDF: the quotation with its number, and the documents that arrived, ticked. Solarium
            gets the same file the visitor downloads. An order is never held up by it: without the PDF the
            order still goes. */
      setPhase({ step: "pdf" });
      const data: QuotationFormData = { category, floor, structureHeight, discom, name: name.trim(), mobile: cleanPhone(phone), pincode };
      const pdfKey = JSON.stringify([quoteKey, sent.quoteNo, received, mark]);
      if (pdfRef.current?.key !== pdfKey) {
        pdfRef.current = null;
        try {
          const blob = await generateQuotationPdfBlob(data, paymentMode, sent.quoteNo, quotationDate(), received, mark);
          pdfRef.current = { key: pdfKey, blob, doc: null };
        } catch {
          pdfRef.current = null;
        }
      }
      const pdf = pdfRef.current;
      if (pdf && !pdf.doc) {
        const links = await uploadLinks(orderId, [{ docType: ORDER_PDF_TYPE, file: pdf.blob }]);
        const path = links.send ? await links.send(0) : null;
        if (path) pdf.doc = { doc_type: ORDER_PDF_TYPE, path, file_name: pdfName(data.name) };
      }

      /* 4. The order, with the number of its quotation. */
      setPhase({ step: "order" });
      // A referral number from the link goes as the referral code, and also as the phone when it is a mobile number.
      const referralDigits = cleanPhone(referral);
      const documents = arrived.flatMap((key) => uploadedRef.current[key] ?? []);
      if (pdf?.doc) documents.push(pdf.doc);
      // The answers to the campaign's questions, only those the visitor answered.
      const answered = form.questions.filter((question) => (answers[question.key] ?? "").trim());
      answeredRef.current = answered;
      const answer = await postJson("/api/order", {
        submission_id: orderId,
        // The village goes as the customer's address. No city: the CRM reads `city` as the district and takes it,
        // with the state, from the PIN code.
        customer: { name: data.name, phone: data.mobile, pincode, address: village.trim(), email: form.email === "hidden" ? "" : email.trim() },
        order: {
          discom: DISCOMS.find((option) => option.label === discom)?.crm,
          project_type: "Residential",
          // The page asks no loan question: a loan mode is a yes, paying without a loan a no.
          loan_interest: paymentMode === "cash" ? "No" : "Yes",
          quote_no: sent.quoteNo ?? undefined,
          campaign_answers: answered.length
            ? answered.map((question) => ({ key: question.key, value: answers[question.key].trim().slice(0, 200) }))
            : undefined,
        },
        referral: {
          name: askReferral ? referralName.trim() : "",
          code: referral.trim(),
          phone: referralDigits.length === 10 ? referralDigits : "",
        },
        documents,
        meta: { ...buildMeta(), language: isGu ? "gu" : "en" },
        website,
      });
      if (!isConfirmed(answer)) {
        showFailure(answer);
        return;
      }

      setResult({
        phone: spacedPhone(data.mobile),
        quoteNo: sent.quoteNo,
        missing,
        devSkipped: sent.skipped || answer.body?.status === "skipped",
        testOk: answer.body?.status === "test-ok",
        pdf: { data, paymentMode, received, mark, blob: pdf?.blob ?? null },
      });
      // A new order gets a new quotation and a new submission id.
      quoteRef.current = null;
      orderIdRef.current = null;
      uploadedRef.current = {};
      lastFilesRef.current = null;
      pdfRef.current = null;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setSubmitError({ kind: "general" });
    } finally {
      setPhase(null);
    }
  }

  /** The order's PDF, from the result screen: the one made during the submit, or made now. */
  async function downloadPdf(order: Result) {
    setDownloading(true);
    try {
      const { data, paymentMode: mode, received, mark: pdfMark, blob } = order.pdf;
      saveBlob(blob ?? (await generateQuotationPdfBlob(data, mode, order.quoteNo, quotationDate(), received, pdfMark)), pdfName(data.name));
    } finally {
      setDownloading(false);
    }
  }

  /* ── The result ── */
  if (result) {
    const number = <strong>{result.phone}</strong>;
    const quoteNo = result.quoteNo ? <strong>{result.quoteNo}</strong> : null;
    const whatsapp = (
      <a href={whatsappUrl(W.documentsGreeting.en)} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
    );
    return (
      <>
        <TestModeBar />
        <Header />
        <main>
          <section className="section is-subtle book order-page">
            <div className="wrap book-wrap bill-wrap">
              <div className="card book-result">
                <ResultScreen
                  level={1}
                  title={<Bi words={W.received} />}
                  action={
                    <>
                      {result.missing.length > 0 && (
                        <Alert meaning="attention">
                          These documents could not be uploaded: {result.missing.map((key) => DOCS[key].en).join("; ")}. Please send
                          them to us on {whatsapp}.
                          <span className="bi-gu" lang="gu">
                            આ દસ્તાવેજો અપલોડ થઈ શક્યા નથી: {result.missing.map((key) => DOCS[key].gu).join("; ")}. કૃપા કરીને તે અમને WhatsApp
                            પર મોકલો.
                          </span>
                        </Alert>
                      )}
                      {result.devSkipped && <Alert meaning="info">Development mode: nothing was sent.</Alert>}
                      <Button
                        variant="primary"
                        size="lg"
                        className="btn-two"
                        loading={downloading}
                        onClick={() => void downloadPdf(result)}
                      >
                        {downloading ? (
                          "Generating PDF…"
                        ) : (
                          <>
                            <Download className="ico" aria-hidden="true" />
                            <span>
                              <Bi words={W.download} />
                            </span>
                          </>
                        )}
                      </Button>
                    </>
                  }
                >
                  {/* A test run says so instead of thanking, so it is never mistaken for a real order. */}
                  {result.testOk ? (
                    "Test OK: nothing was stored."
                  ) : (
                    <>
                      Thank you. Our team will check your documents and contact you on {number} within 24-48 working hours to confirm
                      your order.{quoteNo && <> Your quote number is {quoteNo}.</>}
                      <span className="bi-gu" lang="gu">
                        આભાર. અમારી ટીમ તમારા દસ્તાવેજો તપાસશે અને તમારો ઓર્ડર કન્ફર્મ કરવા 24-48 કામકાજના કલાકોમાં {number} પર તમારો સંપર્ક
                        કરશે.{quoteNo && <> તમારો ક્વોટ નંબર {quoteNo} છે.</>}
                      </span>
                    </>
                  )}
                </ResultScreen>
              </div>
            </div>
          </section>
        </main>
        <Footer />
      </>
    );
  }

  // No-break spaces keep "10 MB" and "10 MB સુધી" whole when the hint wraps on a phone.
  const hintOf = (key: DocKey) =>
    DOCS[key].accept === PHOTO_OR_PDF
      ? "JPG, PNG or PDF, up to 10\u00a0MB / 10\u00a0MB\u00a0સુધી"
      : "JPG or PNG, up to 10\u00a0MB / 10\u00a0MB\u00a0સુધી";
  // A refused file is named in both languages.
  const checkOf = (key: DocKey) => (file: File) => {
    const refusal = checkFile(file, DOCS[key].accept, false, false);
    return refusal ? `${refusal} / ${checkFile(file, DOCS[key].accept, true, false) ?? ""}` : null;
  };
  // The words beside an option: "Included", or the charge it adds.
  const subOf = (option: { sub: string; extra: number }) => (option.extra === 0 && option.sub === INCLUDED.en ? both(INCLUDED) : option.sub);

  let submitWords: Words = W.submit;
  if (phase?.step === "quote") submitWords = W.preparingQuote;
  else if (phase?.step === "upload") {
    submitWords = {
      en: `Uploading document ${phase.current} of ${phase.total}…`,
      gu: `દસ્તાવેજ ${phase.current} / ${phase.total} અપલોડ થઈ રહ્યો છે…`,
    };
  } else if (phase?.step === "pdf") submitWords = W.preparingPdf;
  else if (phase?.step === "order") submitWords = W.sending;

  return (
    <>
      <TestModeBar />
      <Header />

      <main>
        <section className="section is-subtle book order-page">
          <div className="wrap book-wrap">
            <div className="book-head">
              <Link href="/" className="link">
                <ArrowLeft className="ico" aria-hidden="true" />
                {both(W.back)}
              </Link>
              {mark && (
                <div className="order-partner">
                  {/* A logo from the CRM's storage is shown as it is, and asked for as the PDF asks for it. */}
                  {mark.logo && (
                    <Image
                      src={mark.logo.src}
                      alt={mark.logo.alt}
                      width={mark.logo.width}
                      height={mark.logo.height}
                      sizes="88px"
                      unoptimized={mark.logo.remote}
                      crossOrigin={mark.logo.remote ? "anonymous" : undefined}
                      priority
                    />
                  )}
                  <div>
                    <p className="order-partner-headline">
                      {mark.headline.en.join(" ")}
                      {mark.headline.gu.length > 0 && (
                        <span className="bi-gu" lang="gu">
                          {mark.headline.gu.join(" ")}
                        </span>
                      )}
                    </p>
                    {(mark.line.en || mark.line.gu) && (
                      <p className="order-partner-line">
                        <Bi words={mark.line} />
                      </p>
                    )}
                  </div>
                </div>
              )}
              <div className="eyebrow">Solarium</div>
              <h1 className="h-sec">
                <Bi words={W.title} />
              </h1>
              <p className="muted order-intro">
                <Bi words={W.intro} />
              </p>
            </div>

            <form onSubmit={submit} className="book-form" noValidate>
              {/* ══ 1. The system and its quotation ══ */}
              <div className="card book-card">
                <div className="book-card-head">
                  <div className="eyebrow">Step 1 · પગલું ૧</div>
                  <h2 className="t-display-6">
                    <Bi words={W.system} />
                  </h2>
                  <p className="muted">
                    <Bi words={W.systemNote} />
                  </p>
                </div>

                <div className="field">
                  <span className="label" id="orderCategory-label">
                    <Bi words={W.category} />
                  </span>
                  <SegmentedControl
                    label={both(W.category)}
                    labelledBy="orderCategory-label"
                    className="order-seg"
                    value={category}
                    onChange={setCategory}
                    options={[
                      { value: "general", label: "General (સામાન્ય)" },
                      { value: "sc-st", label: "SC / ST" },
                    ]}
                  />
                </div>

                {/* The floors as in Solarium's order form: a picture for each, named by the number of floors. */}
                <div className="field">
                  <span className="label" id="orderFloor-label">
                    <Bi words={W.floor} />
                  </span>
                  <div className="floor-pick" role="radiogroup" aria-labelledby="orderFloor-label">
                    {FLOORS.map((option, index) => (
                      <label key={option.label} className={cx("floor-card", floor === option.label && "is-on")}>
                        <input
                          type="radio"
                          name="orderFloor"
                          className="sr-only"
                          value={option.label}
                          checked={floor === option.label}
                          onChange={() => setFloor(option.label)}
                        />
                        <span className="floor-dot" aria-hidden="true" />
                        <FloorArt floors={index + 1} />
                        <span className="floor-name">
                          <Bi words={FLOOR_NAMES[index]} />
                        </span>
                        <span className="floor-sub">{subOf(option)}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="book-grid">
                  <Field id="orderHeight" label={<Bi words={W.height} />}>
                    <Select id="orderHeight" large value={structureHeight} onChange={(e) => setStructureHeight(e.target.value)}>
                      {HEIGHTS.map((option) => (
                        <option key={option.label} value={option.label}>
                          {`${option.label} (${subOf(option)})`}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field id="orderDiscom" label={<Bi words={W.discom} star />} error={errors.orderDiscom}>
                    <Select
                      id="orderDiscom"
                      large
                      required
                      invalid={Boolean(errors.orderDiscom)}
                      aria-describedby={errors.orderDiscom ? "orderDiscom-error" : undefined}
                      value={discom}
                      onChange={(e) => {
                        setDiscom(e.target.value);
                        clearError("orderDiscom");
                      }}
                    >
                      <option value="">{both(W.select)}</option>
                      {DISCOMS.map((option) => (
                        <option key={option.label} value={option.label}>
                          {`${discomListName(option.label)} / ${DISCOM_GU.get(option.label) ?? option.label} (${option.sub})`}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <p className="muted order-note">
                  More than 4 floors, a structure above 3.0 m or another DISCOM? <Link href="/#quotation">Get a quotation</Link> and our
                  team will contact you.
                  <span className="bi-gu" lang="gu">
                    4 થી વધુ માળ, 3.0 m થી ઊંચું સ્ટ્રક્ચર અથવા અન્ય DISCOM? <Link href="/#quotation">ક્વોટેશન મેળવો</Link> અને અમારી ટીમ તમારો
                    સંપર્ક કરશે.
                  </span>
                </p>

                <hr className="book-rule" />

                <div className="q-quote order-quote">
                  <h3 className="book-sub">
                    <Bi words={W.quotation} />
                  </h3>
                  <QuotationBreakdown
                    idPrefix="order"
                    calc={calc}
                    floor={floor}
                    structureHeight={structureHeight}
                    discom={discom}
                    paymentMode={paymentMode}
                    onPaymentMode={(mode) => {
                      setPaymentMode(mode);
                      clearError("orderPayment");
                    }}
                  />
                  {errors.orderPayment && (
                    <Alert meaning="negative" role="alert">
                      {errors.orderPayment}
                    </Alert>
                  )}
                </div>
              </div>

              {/* ══ 2. The visitor ══ */}
              <div className="card book-card">
                <div className="book-card-head">
                  <div className="eyebrow">Step 2 · પગલું ૨</div>
                  <h2 className="t-display-6">
                    <Bi words={W.details} />
                  </h2>
                </div>

                <Field id="orderName" label={<Bi words={W.name} star />} help={<Bi words={W.nameHelp} />} error={errors.orderName}>
                  <Input
                    id="orderName"
                    type="text"
                    large
                    required
                    autoComplete="name"
                    maxLength={120}
                    invalid={Boolean(errors.orderName)}
                    aria-describedby={["orderName-help", errors.orderName ? "orderName-error" : null].filter(Boolean).join(" ")}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearError("orderName");
                    }}
                  />
                </Field>

                <div className="book-grid">
                  <Field id="orderPhone" label={<Bi words={W.phone} star />} help={<Bi words={W.phoneHelp} />} error={errors.orderPhone}>
                    <Input
                      id="orderPhone"
                      type="tel"
                      large
                      required
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={16}
                      invalid={Boolean(errors.orderPhone)}
                      aria-describedby={["orderPhone-help", errors.orderPhone ? "orderPhone-error" : null].filter(Boolean).join(" ")}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        clearError("orderPhone");
                      }}
                    />
                  </Field>
                  <Field
                    id="orderPincode"
                    label={<Bi words={W.pincode} star />}
                    help={<Bi words={W.pincodeHelp} />}
                    error={errors.orderPincode}
                  >
                    <Input
                      id="orderPincode"
                      type="text"
                      large
                      required
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      invalid={Boolean(errors.orderPincode)}
                      aria-describedby={["orderPincode-help", errors.orderPincode ? "orderPincode-error" : null].filter(Boolean).join(" ")}
                      value={pincode}
                      onChange={(e) => {
                        setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                        clearError("orderPincode");
                      }}
                    />
                  </Field>
                  <Field id="orderVillage" label={<Bi words={W.village} star={form.cityVillage === "required"} />} error={errors.orderVillage}>
                    <Input
                      id="orderVillage"
                      type="text"
                      large
                      required={form.cityVillage === "required"}
                      autoComplete="address-level2"
                      maxLength={VILLAGE_MAX}
                      invalid={Boolean(errors.orderVillage)}
                      aria-describedby={errors.orderVillage ? "orderVillage-error" : undefined}
                      value={village}
                      onChange={(e) => {
                        setVillage(e.target.value);
                        clearError("orderVillage");
                      }}
                    />
                  </Field>
                  {form.email !== "hidden" && (
                    <Field
                      id="orderEmail"
                      label={<Bi words={form.email === "required" ? W.emailRequired : W.email} star={form.email === "required"} />}
                      error={errors.orderEmail}
                    >
                      <Input
                        id="orderEmail"
                        type="email"
                        large
                        required={form.email === "required"}
                        inputMode="email"
                        autoComplete="email"
                        maxLength={EMAIL_MAX}
                        invalid={Boolean(errors.orderEmail)}
                        aria-describedby={errors.orderEmail ? "orderEmail-error" : undefined}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearError("orderEmail");
                        }}
                      />
                    </Field>
                  )}
                </div>

                {/* A campaign's own questions, up to three. */}
                {form.questions.map((question) => {
                  const id = questionField(question);
                  const value = answers[question.key] ?? "";
                  const answer = (next: string) => {
                    setAnswers((current) => ({ ...current, [question.key]: next }));
                    clearError(id);
                  };
                  const choices = question.type === "yes-no" ? [W.yes, W.no] : question.options;
                  return (
                    <Field key={id} id={id} label={<Bi words={question.label} star={question.required} />} error={errors[id]}>
                      {question.type === "text" ? (
                        <Input
                          id={id}
                          type="text"
                          large
                          required={question.required}
                          autoComplete="off"
                          maxLength={200}
                          invalid={Boolean(errors[id])}
                          aria-describedby={errors[id] ? `${id}-error` : undefined}
                          value={value}
                          onChange={(e) => answer(e.target.value)}
                        />
                      ) : (
                        <Select
                          id={id}
                          large
                          required={question.required}
                          invalid={Boolean(errors[id])}
                          aria-describedby={errors[id] ? `${id}-error` : undefined}
                          value={value}
                          onChange={(e) => answer(e.target.value)}
                        >
                          <option value="">{both(W.select)}</option>
                          {choices.map((choice, index) => (
                            <option key={`${index}-${choice.en}`} value={choice.en}>
                              {choice.gu ? both(choice) : choice.en}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  );
                })}
              </div>

              {/* ══ 3. The documents ══ */}
              <div className="card book-card">
                <div className="book-card-head">
                  <div className="eyebrow">Step 3 · પગલું ૩</div>
                  <h2 className="t-display-6">
                    <Bi words={W.documents} />
                  </h2>
                  <p className="muted">
                    <Bi words={docRule("orderBank") === "hidden" ? W.documentsNoteNoBank : W.documentsNote} />
                  </p>
                </div>

                <div className="book-grid">
                  {shownDocs.map((key) => (
                    <FileUpload
                      key={key}
                      id={key}
                      label={<Bi words={DOCS[key]} star={docRule(key) === "required"} />}
                      hint={hintOf(key)}
                      accept={DOCS[key].accept}
                      value={files[key]}
                      onChange={(file) => {
                        setFiles((current) => ({ ...current, [key]: file }));
                        clearError(key);
                      }}
                      check={checkOf(key)}
                      chooseLabel={<Bi words={W.upload} />}
                      removeLabel={both(W.remove)}
                      error={errors[key]}
                    />
                  ))}
                </div>

                <p className="muted bill-privacy">
                  Read how we handle your details in our <Link href="/privacy">privacy policy</Link>.
                  <span className="bi-gu" lang="gu">
                    અમે તમારી વિગતો કેવી રીતે સંભાળીએ છીએ તે અમારી <Link href="/privacy">ગોપનીયતા નીતિ (privacy policy)</Link>માં વાંચો.
                  </span>
                </p>
              </div>

              {/* ══ 4. The referral, optional. Not where a campaign leaves it out: the partner is the referral there. ══ */}
              {askReferral && (
                <div className="card book-card">
                  <div className="book-card-head">
                    <div className="eyebrow">Step 4 · પગલું ૪</div>
                    <h2 className="t-display-6">
                      <Bi words={W.referral} />
                    </h2>
                    <p className="muted">
                      <Bi words={W.referralNote} />
                    </p>
                  </div>
                  <div className="book-grid">
                    <Field id="orderReferralName" label={<Bi words={W.referralName} />} error={errors.orderReferralName}>
                      <Input
                        id="orderReferralName"
                        type="text"
                        large
                        autoComplete="off"
                        maxLength={REFERRAL_NAME_MAX}
                        invalid={Boolean(errors.orderReferralName)}
                        aria-describedby={errors.orderReferralName ? "orderReferralName-error" : undefined}
                        value={referralName}
                        onChange={(e) => {
                          setReferralName(e.target.value);
                          clearError("orderReferralName");
                        }}
                      />
                    </Field>
                    <Field
                      id="orderReferralNumber"
                      label={<Bi words={W.referralNumber} />}
                      help={<Bi words={W.referralNumberHelp} />}
                      error={errors.orderReferralNumber}
                    >
                      <Input
                        id="orderReferralNumber"
                        type="text"
                        large
                        autoComplete="off"
                        maxLength={REFERRAL_MAX}
                        invalid={Boolean(errors.orderReferralNumber)}
                        aria-describedby={["orderReferralNumber-help", errors.orderReferralNumber ? "orderReferralNumber-error" : null]
                          .filter(Boolean)
                          .join(" ")}
                        value={referral}
                        onChange={(e) => {
                          setReferralTyped(e.target.value);
                          clearError("orderReferralNumber");
                        }}
                      />
                    </Field>
                  </div>
                </div>
              )}

              {submitError && (
                <Alert meaning="negative" role="alert">
                  {submitError.kind === "rate"
                    ? "Too many requests right now. Please try again in a few minutes or message us on WhatsApp at "
                    : "We could not submit your order. Please try again or message us on WhatsApp at "}
                  <a {...WHATSAPP_LINK}>8003080020</a>.{submitError.detail ? ` ${submitError.detail}` : ""}
                  <span className="bi-gu" lang="gu">
                    {submitError.kind === "rate"
                      ? "અત્યારે ઘણી બધી વિનંતીઓ આવી છે. કૃપા કરીને થોડી મિનિટો પછી ફરી પ્રયાસ કરો અથવા 8003080020 પર WhatsApp કરો."
                      : "અમે તમારો ઓર્ડર સબમિટ કરી શક્યા નથી. કૃપા કરીને ફરી પ્રયાસ કરો અથવા 8003080020 પર WhatsApp કરો."}
                  </span>
                </Alert>
              )}

              <div className="book-actions">
                <Button variant="primary" size="lg" type="submit" className="btn-two" loading={submitting}>
                  <span>
                    <Bi words={submitWords} />
                  </span>
                </Button>
              </div>

              {/* Left empty by people. Bots that fill it are answered without sending anything. */}
              <input
                type="text"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="sr-only"
              />
            </form>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

/**
 * The order page as the address asks for it. A link inside the site can lead from one address of the page to
 * another (from the dairy's link to the menu's "Create your order") without loading the page again: the form
 * then starts afresh, so the partner's mark and the referral follow the new address.
 */
export function OrderFormForAddress() {
  const search = useSearchParams().toString();
  return <OrderForm key={search} />;
}
