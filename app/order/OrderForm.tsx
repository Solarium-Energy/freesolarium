"use client";

import { ArrowLeft, Download } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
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
  visitSource,
  type PostResult,
} from "../lib/leadClient";
import { partnerOf } from "../lib/partners";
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

/* An order has a price, so the page offers the options that have one. The others ("Our team will contact you")
   stay with the quotation, where the team calls back. */
const FLOORS = FLOOR_OPTIONS.filter((option) => !("custom" in option));
const HEIGHTS = STRUCTURE_HEIGHT_OPTIONS.filter((option) => !("custom" in option));
const DISCOMS = DISCOM_OPTIONS.filter((option) => !("custom" in option));

const PHOTO_OR_PDF = `${IMAGE_TYPES},application/pdf`;
const ORDER_PDF_TYPE = "order-pdf";
const REFERRAL_MAX = 40;

/* The seven documents of an order, in page order: in two columns the bill stands beside the bank proof, whose
   names have to match, and the two sides of the Aadhaar card beside each other. The key is the id of the file box. `docType` is the CRM's
   kind for the file, and `tick` the line of the PDF's "Documents received" that the file counts for. */
type DocKey = "orderBill" | "orderBank" | "orderAadhaarFront" | "orderAadhaarBack" | "orderPan" | "orderHouse" | "orderRoof";

const DOCS: Record<DocKey, { docType: string; accept: string; en: string; gu: string; tick: OrderDocumentKey }> = {
  orderBill: { docType: "electricity-bill", accept: PHOTO_OR_PDF, en: "Light bill (latest)", gu: "લાઇટ બિલ (નવીનતમ)", tick: "bill" },
  orderBank: {
    docType: "bank-proof",
    accept: PHOTO_OR_PDF,
    en: "Cancelled cheque or passbook, first page",
    gu: "કેન્સલ કરેલો ચેક અથવા પાસબુકનું પહેલું પાનું",
    tick: "bank",
  },
  orderAadhaarFront: { docType: "aadhaar-front", accept: IMAGE_TYPES, en: "Aadhaar card, front", gu: "આધાર કાર્ડ, આગળનો ભાગ", tick: "aadhaar" },
  orderAadhaarBack: { docType: "aadhaar-back", accept: IMAGE_TYPES, en: "Aadhaar card, back", gu: "આધાર કાર્ડ, પાછળનો ભાગ", tick: "aadhaar" },
  orderPan: { docType: "pan", accept: IMAGE_TYPES, en: "PAN card, front", gu: "PAN કાર્ડ, આગળનો ભાગ", tick: "pan" },
  orderHouse: { docType: "house-photo", accept: IMAGE_TYPES, en: "House photo (all floors visible)", gu: "ઘરનો ફોટો (બધા માળ દેખાય તે રીતે)", tick: "house" },
  orderRoof: { docType: "rooftop-photo", accept: IMAGE_TYPES, en: "Roof photo", gu: "છતનો ફોટો", tick: "roof" },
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

type FieldKey = "orderDiscom" | "orderPayment" | "orderName" | "orderPhone" | "orderPincode" | DocKey;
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
  pdf: { data: QuotationFormData; paymentMode: PaymentMode; received: OrderDocumentKey[]; blob: Blob | null };
};

/* The fields in page order, and the element that takes the focus for each. */
const FIELD_ORDER: FieldKey[] = ["orderDiscom", "orderPayment", "orderName", "orderPhone", "orderPincode", ...DOC_KEYS];
const focusId = (key: FieldKey) => (key === "orderPayment" ? "order-pay-title" : key in DOCS ? `${key}-zone` : key);

/** The control that shows the error of a contract field path. */
function fieldOf(path: string): FieldKey | null {
  if (path === "customer.name") return "orderName";
  if (path === "customer.phone") return "orderPhone";
  if (path === "customer.pincode") return "orderPincode";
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

/* A referral number from the link (`?ref=`) and the visit's campaign source, read like test mode is read. */
const subscribe = () => () => {};
function referralFromLink() {
  return (new URLSearchParams(window.location.search).get("ref") ?? "").trim().slice(0, REFERRAL_MAX);
}

/** Scrolls the first field with an error to the middle of the screen and focuses it. */
function showFirst(errors: FieldErrors) {
  const first = FIELD_ORDER.find((key) => errors[key]);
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
  const [files, setFiles] = useState<FileState>(NO_FILES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [phase, setPhase] = useState<Phase | null>(null);
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [website, setWebsite] = useState("");
  const referral = useSyncExternalStore(subscribe, referralFromLink, () => "");
  // The mark of a partner, for a visitor who came through that partner's link. Nobody else sees it.
  const partner = partnerOf(useSyncExternalStore(subscribe, visitSource, () => ""));

  // What is kept for a retry, so that nothing reaches the CRM twice: the quotation that was sent and its
  // number, the order's submission id while the chosen files stay the same, the files that arrived, the PDF.
  const quoteRef = useRef<{ key: string; id: string; confirmed: boolean; quoteNo: string | null; skipped: boolean } | null>(null);
  const orderIdRef = useRef<string | null>(null);
  const uploadedRef = useRef<Partial<Record<DocKey, UploadedDoc>>>({});
  const lastFilesRef = useRef<FileState | null>(null);
  const pdfRef = useRef<{ key: string; blob: Blob; doc: UploadedDoc | null } | null>(null);

  const submitting = phase !== null;
  const calc = computeQuotationNumbers(floor, structureHeight, discom, category);

  function clearError(key: FieldKey) {
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function validate() {
    const next: FieldErrors = {};
    const photoOrPdf = isGu ? "ફોટો અથવા PDF ઉમેરો" : "Add a photo or PDF";
    const photo = isGu ? "ફોટો ઉમેરો" : "Add a photo";
    if (!discom) next.orderDiscom = isGu ? "તમારી DISCOM પસંદ કરો" : "Choose your DISCOM";
    if (!paymentMode) next.orderPayment = isGu ? "તમારી ચુકવણીની રીત પસંદ કરો" : "Choose your payment mode";
    if (name.trim().length < 2) next.orderName = isGu ? "તમારું પૂરું નામ દાખલ કરો" : "Enter your full name";
    if (cleanPhone(phone).length !== 10) next.orderPhone = isGu ? "10-અંકનો મોબાઈલ નંબર દાખલ કરો" : "Enter a 10-digit number";
    if (!PINCODE_PATTERN.test(pincode)) {
      next.orderPincode = isGu ? "તમારા PIN કોડના બધા 6 અંક દાખલ કરો" : "Enter all 6 digits of your PIN code";
    }
    for (const key of DOC_KEYS) {
      if (!files[key]) next[key] = DOCS[key].accept === PHOTO_OR_PDF ? photoOrPdf : photo;
    }
    setErrors(next);
    showFirst(next);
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
      const key = fieldOf(path);
      if (key) next[key] = next[key] ?? String(text);
      else unmatched = true;
    }
    if (Object.keys(next).length) {
      setErrors(next);
      showFirst(next);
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

      const pending = DOC_KEYS.filter((key) => files[key] && !uploadedRef.current[key]);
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
            showFirst(next);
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
      const missing = DOC_KEYS.filter((key) => !uploadedRef.current[key]);
      // The Aadhaar card counts when both of its sides arrived.
      const bothSides = Boolean(uploadedRef.current.orderAadhaarFront && uploadedRef.current.orderAadhaarBack);
      const received = [...new Set(arrived.map((key) => DOCS[key].tick))].filter((tick) => tick !== "aadhaar" || bothSides);

      /* 3. The order's PDF: the quotation with its number, and the documents that arrived, ticked. Solarium
            gets the same file the visitor downloads. An order is never held up by it: without the PDF the
            order still goes. */
      setPhase({ step: "pdf" });
      const data: QuotationFormData = { category, floor, structureHeight, discom, name: name.trim(), mobile: cleanPhone(phone), pincode };
      const pdfKey = JSON.stringify([quoteKey, sent.quoteNo, received]);
      if (pdfRef.current?.key !== pdfKey) {
        pdfRef.current = null;
        try {
          const blob = await generateQuotationPdfBlob(data, paymentMode, sent.quoteNo, quotationDate(), received);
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
      const answer = await postJson("/api/order", {
        submission_id: orderId,
        customer: { name: data.name, phone: data.mobile, pincode },
        order: {
          discom: DISCOMS.find((option) => option.label === discom)?.crm,
          project_type: "Residential",
          // The page asks no loan question: a loan mode is a yes, paying without a loan a no.
          loan_interest: paymentMode === "cash" ? "No" : "Yes",
          quote_no: sent.quoteNo ?? undefined,
        },
        referral: { code: referral, phone: referralDigits.length === 10 ? referralDigits : "" },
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
        pdf: { data, paymentMode, received, blob: pdf?.blob ?? null },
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
      const { data, paymentMode: mode, received, blob } = order.pdf;
      saveBlob(blob ?? (await generateQuotationPdfBlob(data, mode, order.quoteNo, quotationDate(), received)), pdfName(data.name));
    } finally {
      setDownloading(false);
    }
  }

  /* ── The result ── */
  if (result) {
    const number = <strong>{result.phone}</strong>;
    const quoteNo = result.quoteNo ? <strong>{result.quoteNo}</strong> : null;
    return (
      <>
        <TestModeBar />
        <Header />
        <main>
          <section className="section is-subtle book">
            <div className="wrap book-wrap bill-wrap">
              <div className="card book-result">
                <ResultScreen
                  level={1}
                  title={isGu ? "ઓર્ડર મળી ગયો" : "Order received"}
                  action={
                    <>
                      {result.missing.length > 0 && (
                        <Alert meaning="attention">
                          {isGu ? "આ દસ્તાવેજો અપલોડ થઈ શક્યા નથી: " : "These documents could not be uploaded: "}
                          {result.missing.map((key) => (isGu ? DOCS[key].gu : DOCS[key].en)).join("; ")}.{" "}
                          {isGu ? "કૃપા કરીને તે અમને " : "Please send them to us on "}
                          <a
                            href={whatsappUrl(isGu ? "સોલેરિયમ ઓર્ડર માટે મારા દસ્તાવેજો" : "My documents for my Solarium order")}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            WhatsApp
                          </a>
                          {isGu ? " પર મોકલો." : "."}
                        </Alert>
                      )}
                      {result.devSkipped && (
                        <Alert meaning="info">
                          {isGu ? "ડેવલપમેન્ટ મોડ: કંઈ મોકલવામાં આવ્યું નથી." : "Development mode: nothing was sent."}
                        </Alert>
                      )}
                      <Button variant="primary" size="lg" loading={downloading} onClick={() => void downloadPdf(result)}>
                        {downloading ? (
                          "Generating PDF…"
                        ) : (
                          <>
                            <Download className="ico" aria-hidden="true" />
                            {isGu ? "તમારો ઓર્ડર ડાઉનલોડ કરો (PDF)" : "Download your order (PDF)"}
                          </>
                        )}
                      </Button>
                    </>
                  }
                >
                  {/* A test run says so instead of thanking, so it is never mistaken for a real order. */}
                  {result.testOk ? (
                    "Test OK: nothing was stored."
                  ) : isGu ? (
                    <>
                      આભાર. અમારી ટીમ તમારા દસ્તાવેજો તપાસશે અને તમારો ઓર્ડર કન્ફર્મ કરવા 24-48 કામકાજના કલાકોમાં {number} પર તમારો સંપર્ક
                      કરશે.{quoteNo && <> તમારો ક્વોટ નંબર {quoteNo} છે.</>}
                    </>
                  ) : (
                    <>
                      Thank you. Our team will check your documents and contact you on {number} within 24-48 working hours to confirm
                      your order.{quoteNo && <> Your quote number is {quoteNo}.</>}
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

  const choose = isGu ? "અપલોડ કરવા માટે ક્લિક કરો" : "Click to upload";
  const remove = isGu ? "દૂર કરો" : "Remove";
  const hintOf = (key: DocKey) =>
    DOCS[key].accept === PHOTO_OR_PDF
      ? isGu
        ? "JPG, PNG અથવા PDF, 10 MB સુધી"
        : "JPG, PNG or PDF, up to 10 MB"
      : isGu
        ? "JPG અથવા PNG, 10 MB સુધી"
        : "JPG or PNG, up to 10 MB";
  // The words beside an option: "Included", or the charge it adds.
  const optionText = (option: { label: string; guLabel: string; sub: string; guSub: string }) =>
    `${isGu ? option.guLabel : option.label} (${isGu ? option.guSub : option.sub})`;

  let submitLabel = isGu ? "ઓર્ડર સબમિટ કરો" : "Submit order";
  if (phase?.step === "quote") submitLabel = isGu ? "તમારું ક્વોટેશન તૈયાર થઈ રહ્યું છે…" : "Preparing your quotation…";
  else if (phase?.step === "upload") {
    submitLabel = isGu
      ? `દસ્તાવેજ ${phase.current} / ${phase.total} અપલોડ થઈ રહ્યો છે…`
      : `Uploading document ${phase.current} of ${phase.total}…`;
  } else if (phase?.step === "pdf") submitLabel = isGu ? "તમારા ઓર્ડરની PDF તૈયાર થઈ રહી છે…" : "Preparing your order PDF…";
  else if (phase?.step === "order") submitLabel = isGu ? "તમારો ઓર્ડર મોકલી રહ્યા છીએ…" : "Submitting your order…";

  return (
    <>
      <TestModeBar />
      <Header />

      <main>
        <section className="section is-subtle book">
          <div className="wrap book-wrap">
            <div className="book-head">
              <Link href="/" className="link">
                <ArrowLeft className="ico" aria-hidden="true" />
                {isGu ? "મુખ્ય પૃષ્ઠ પર પાછા જાઓ" : "Back to home"}
              </Link>
              {partner && (
                <div className="order-partner">
                  <Image
                    src={partner.logo.src}
                    alt={isGu ? partner.logo.alt.gu : partner.logo.alt.en}
                    width={partner.logo.width}
                    height={partner.logo.height}
                    sizes="88px"
                    priority
                  />
                  <div>
                    <p className="order-partner-headline">{(isGu ? partner.headline.gu : partner.headline.en).join(" ")}</p>
                    <p className="order-partner-line">{isGu ? partner.line.gu : partner.line.en}</p>
                  </div>
                </div>
              )}
              <div className="eyebrow">{isGu ? "સોલેરિયમ (Solarium)" : "Solarium"}</div>
              <h1 className="h-sec">{isGu ? "તમારો ઓર્ડર બનાવો" : "Create your order"}</h1>
              <p className="muted order-intro">
                {isGu
                  ? "એક જ પેજ પર તમારી સિસ્ટમ પસંદ કરો, તમારું ક્વોટેશન જુઓ અને તમારા દસ્તાવેજો મોકલો."
                  : "Choose your system, see your quotation and send your documents on one page."}
              </p>
            </div>

            <form onSubmit={submit} className="book-form" noValidate>
              {/* ══ 1. The system and its quotation ══ */}
              <div className="card book-card">
                <div className="book-card-head">
                  <div className="eyebrow">{isGu ? "પગલું ૧" : "Step 1"}</div>
                  <h2 className="t-display-6">{isGu ? "તમારી સિસ્ટમ" : "Your system"}</h2>
                  <p className="muted">
                    {isGu
                      ? "તમારા ઘર મુજબ પસંદ કરો. નીચેનું ક્વોટેશન તમારી પસંદગી મુજબ બદલાય છે."
                      : "Choose what fits your home. The quotation below follows your choices."}
                  </p>
                </div>

                <div className="book-grid">
                  <div className="field">
                    <span className="label" id="orderCategory-label">
                      {isGu ? "તમારી શ્રેણી" : "Your category"}
                    </span>
                    <SegmentedControl
                      label={isGu ? "તમારી શ્રેણી" : "Your category"}
                      labelledBy="orderCategory-label"
                      className="order-seg"
                      value={category}
                      onChange={setCategory}
                      options={[
                        { value: "general", label: isGu ? "સામાન્ય (General)" : "General" },
                        { value: "sc-st", label: "SC / ST" },
                      ]}
                    />
                  </div>
                  <Field id="orderFloor" label={isGu ? "ફ્લોર" : "Floor"}>
                    <Select id="orderFloor" large value={floor} onChange={(e) => setFloor(e.target.value)}>
                      {FLOORS.map((option) => (
                        <option key={option.label} value={option.label}>
                          {optionText(option)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field id="orderHeight" label={isGu ? "સ્ટ્રક્ચરની ઊંચાઈ" : "Structure height"}>
                    <Select id="orderHeight" large value={structureHeight} onChange={(e) => setStructureHeight(e.target.value)}>
                      {HEIGHTS.map((option) => (
                        <option key={option.label} value={option.label}>
                          {optionText(option)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field id="orderDiscom" label="DISCOM" required error={errors.orderDiscom}>
                    <Select
                      id="orderDiscom"
                      large
                      invalid={Boolean(errors.orderDiscom)}
                      aria-describedby={errors.orderDiscom ? "orderDiscom-error" : undefined}
                      value={discom}
                      onChange={(e) => {
                        setDiscom(e.target.value);
                        clearError("orderDiscom");
                      }}
                    >
                      <option value="">{isGu ? "તમારી DISCOM પસંદ કરો" : "Choose your DISCOM"}</option>
                      {DISCOMS.map((option) => (
                        <option key={option.label} value={option.label}>
                          {optionText(option)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <p className="muted order-note">
                  {isGu ? (
                    <>
                      G+5 કે તેથી વધુ, 3.0 m થી ઊંચું સ્ટ્રક્ચર અથવા અન્ય DISCOM? <Link href="/#quotation">ક્વોટેશન મેળવો</Link> અને અમારી ટીમ
                      તમારો સંપર્ક કરશે.
                    </>
                  ) : (
                    <>
                      G+5 and above, a structure above 3.0 m or another DISCOM? <Link href="/#quotation">Get a quotation</Link> and our
                      team will contact you.
                    </>
                  )}
                </p>

                <hr className="book-rule" />

                <div className="q-quote order-quote">
                  <h3 className="book-sub">{isGu ? "તમારું ક્વોટેશન" : "Your quotation"}</h3>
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
                  <div className="eyebrow">{isGu ? "પગલું ૨" : "Step 2"}</div>
                  <h2 className="t-display-6">{isGu ? "તમારી વિગતો" : "Your details"}</h2>
                </div>

                <Field
                  id="orderName"
                  label={isGu ? "પૂરું નામ" : "Full name"}
                  required
                  help={isGu ? "તમારું નામ તમારા લાઇટ બિલમાં છે તે પ્રમાણે લખો." : "Write your name as it is on your light bill."}
                  error={errors.orderName}
                >
                  <Input
                    id="orderName"
                    type="text"
                    large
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
                  <Field id="orderPhone" label={isGu ? "મોબાઇલ નંબર" : "Mobile number"} required error={errors.orderPhone}>
                    <Input
                      id="orderPhone"
                      type="tel"
                      large
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={16}
                      invalid={Boolean(errors.orderPhone)}
                      aria-describedby={errors.orderPhone ? "orderPhone-error" : undefined}
                      placeholder={isGu ? "10 અંકનો મોબાઇલ નંબર" : "10 digit mobile number"}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        clearError("orderPhone");
                      }}
                    />
                  </Field>
                  <Field id="orderPincode" label={isGu ? "PIN કોડ" : "PIN code"} required error={errors.orderPincode}>
                    <Input
                      id="orderPincode"
                      type="text"
                      large
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      invalid={Boolean(errors.orderPincode)}
                      aria-describedby={errors.orderPincode ? "orderPincode-error" : undefined}
                      placeholder={isGu ? "6 અંકનો PIN કોડ" : "6 digit PIN code"}
                      value={pincode}
                      onChange={(e) => {
                        setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                        clearError("orderPincode");
                      }}
                    />
                  </Field>
                </div>
              </div>

              {/* ══ 3. The documents ══ */}
              <div className="card book-card">
                <div className="book-card-head">
                  <div className="eyebrow">{isGu ? "પગલું ૩" : "Step 3"}</div>
                  <h2 className="t-display-6">{isGu ? "તમારા દસ્તાવેજો" : "Your documents"}</h2>
                  <p className="muted">
                    {isGu
                      ? "સ્પષ્ટ ફોટા, દરેક 10 MB સુધી. સાતેય જરૂરી છે. બેંક ખાતું તમારા લાઇટ બિલમાં છે તે જ નામે હોવું જોઈએ."
                      : "Clear photos, up to 10 MB each. All seven are needed. The bank account should be in the same name as your light bill."}
                  </p>
                </div>

                <div className="book-grid">
                  {DOC_KEYS.map((key) => (
                    <FileUpload
                      key={key}
                      id={key}
                      label={isGu ? DOCS[key].gu : DOCS[key].en}
                      required
                      hint={hintOf(key)}
                      accept={DOCS[key].accept}
                      value={files[key]}
                      onChange={(file) => {
                        setFiles((current) => ({ ...current, [key]: file }));
                        clearError(key);
                      }}
                      check={(file) => checkFile(file, DOCS[key].accept, isGu, false)}
                      chooseLabel={choose}
                      removeLabel={remove}
                      error={errors[key]}
                    />
                  ))}
                </div>

                <p className="muted bill-privacy">
                  {isGu ? (
                    <>
                      અમે તમારી વિગતો કેવી રીતે સંભાળીએ છીએ તે અમારી <Link href="/privacy">ગોપનીયતા નીતિ (privacy policy)</Link>માં વાંચો.
                    </>
                  ) : (
                    <>
                      Read how we handle your details in our <Link href="/privacy">privacy policy</Link>.
                    </>
                  )}
                </p>
              </div>

              {submitError && (
                <Alert meaning="negative" role="alert">
                  {submitError.kind === "rate"
                    ? isGu
                      ? "અત્યારે ઘણી બધી વિનંતીઓ આવી છે. કૃપા કરીને થોડી મિનિટો પછી ફરી પ્રયાસ કરો અથવા "
                      : "Too many requests right now. Please try again in a few minutes or message us on WhatsApp at "
                    : isGu
                      ? "અમે તમારો ઓર્ડર સબમિટ કરી શક્યા નથી. કૃપા કરીને ફરી પ્રયાસ કરો અથવા "
                      : "We could not submit your order. Please try again or message us on WhatsApp at "}
                  <a {...WHATSAPP_LINK}>8003080020</a>
                  {isGu ? " પર WhatsApp કરો." : "."}
                  {submitError.detail ? ` ${submitError.detail}` : ""}
                </Alert>
              )}

              <div className="book-actions">
                <Button variant="primary" size="lg" type="submit" loading={submitting}>
                  {submitLabel}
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
