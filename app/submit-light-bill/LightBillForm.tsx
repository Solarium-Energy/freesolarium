"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import Footer from "../components/Footer";
import Header from "../components/Header";
import TestModeBar from "../components/TestModeBar";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import { Field, Input } from "../components/ui/Field";
import FileUpload from "../components/ui/FileUpload";
import ResultScreen from "../components/ui/ResultScreen";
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
  type PostResult,
} from "../lib/leadClient";
import { PINCODE_PATTERN } from "../lib/quotation";

/* The light bill input of the booking form: photos or a PDF. */
const BILL_ACCEPT = `${IMAGE_TYPES},application/pdf`;
const BILL_DOC_TYPE = "electricity-bill";
const REFERRAL_MAX = 40;

type FieldKey = "billPhone" | "billPincode" | "lightBill" | "billReferral";
type FieldErrors = Partial<Record<FieldKey, string>>;
type UploadedDoc = { doc_type: string; path: string; file_name: string };
type SubmitError = { kind: "general" | "rate"; detail?: string };
type Result = { billReceived: boolean; phone: string; devSkipped: boolean; testOk: boolean };

/* The fields in page order, and the element that takes the focus for each. */
const FIELD_ORDER: FieldKey[] = ["billPhone", "billPincode", "lightBill", "billReferral"];
const FOCUS_IDS: Record<FieldKey, string> = {
  billPhone: "billPhone",
  billPincode: "billPincode",
  lightBill: "lightBill-zone",
  billReferral: "billReferral",
};

/** The control that shows the error of a contract field path. */
function fieldOf(path: string): FieldKey | null {
  if (path === "customer.phone") return "billPhone";
  if (path === "customer.pincode") return "billPincode";
  if (path === "referral.code" || path === "referral.phone") return "billReferral";
  if (path === "documents" || path.startsWith("documents.")) return "lightBill";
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

/* A referral number from the link (`?ref=`), read like test mode is read. */
const subscribe = () => () => {};
function referralFromLink() {
  return (new URLSearchParams(window.location.search).get("ref") ?? "").trim().slice(0, REFERRAL_MAX);
}

/** Scrolls the first field with an error to the middle of the screen and focuses it. */
function showFirst(errors: FieldErrors) {
  const first = FIELD_ORDER.find((key) => errors[key]);
  if (!first) return;
  // A chosen bill shows its row instead of the zone: then its label is scrolled to.
  const element = document.getElementById(FOCUS_IDS[first]) ?? document.getElementById(`${first}-label`);
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
  element?.focus();
}

/** The light bill page: a mobile number, a PIN code, the latest light bill and a referral number, sent to the CRM. */
export default function LightBillForm() {
  const { isGu } = useLanguage();
  // A visitor who comes from the quotation has typed the mobile number and the PIN code there already.
  const [phone, setPhone] = useState(rememberedVisitorPhone);
  const [pincode, setPincode] = useState(rememberedVisitorPincode);
  const [bill, setBill] = useState<File | null>(null);
  // What the visitor typed in "Referral number". Until then the field shows the number from the link.
  const [referralTyped, setReferralTyped] = useState<string | null>(null);
  const referralLinked = useSyncExternalStore(subscribe, referralFromLink, () => "");
  const referral = referralTyped ?? referralLinked;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [website, setWebsite] = useState("");

  // One submission id per form session. Kept for a retry while the chosen bill
  // stays the same, so a bill that already reached the CRM is not sent again.
  const submissionIdRef = useRef<string | null>(null);
  const uploadedRef = useRef<UploadedDoc | null>(null);
  const lastBillRef = useRef<File | null>(null);

  function clearError(key: FieldKey) {
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function validate() {
    const next: FieldErrors = {};
    if (cleanPhone(phone).length !== 10) next.billPhone = isGu ? "10-અંકનો મોબાઈલ નંબર દાખલ કરો" : "Enter a 10-digit number";
    if (!PINCODE_PATTERN.test(pincode)) {
      next.billPincode = isGu ? "તમારા PIN કોડના બધા 6 અંક દાખલ કરો" : "Enter all 6 digits of your PIN code";
    }
    if (!bill) next.lightBill = isGu ? "તમારા લાઇટ બિલનો ફોટો અથવા PDF ઉમેરો" : "Add a photo or PDF of your light bill";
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

  /**
   * Uploads the bill through a one-time link, as the booking page does. A 400 is shown under the bill and
   * nothing is sent. Any other failure, or an upload that fails twice, goes on without the bill.
   */
  async function uploadBill(submissionId: string, file: File): Promise<{ done: boolean; invalid?: PostResult }> {
    const links = await postJson("/api/order/upload-links", {
      submission_id: submissionId,
      files: [{ doc_type: BILL_DOC_TYPE, content_type: fileType(file), size: file.size }],
      website,
    });
    if (links.status === 400) return { done: false, invalid: links };

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const bucket = links.body?.bucket;
    const answered = Array.isArray(links.body?.files) ? (links.body.files as Record<string, unknown>[]) : [];
    // The link names the position of its file in the request (`index`). Without one, it is matched by its own position.
    const byIndex = answered.length > 0 && answered.every((entry) => Number.isInteger(entry.index));
    if (!isConfirmed(links) || links.body?.status !== "ok" || typeof bucket !== "string" || !supabaseUrl || !publishableKey) {
      return { done: false };
    }
    const link = byIndex ? answered.find((entry) => entry.index === 0) : answered[0];
    if (!link || link.doc_type !== BILL_DOC_TYPE || typeof link.path !== "string" || typeof link.token !== "string") {
      return { done: false };
    }

    let storage;
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const supabase = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      storage = supabase.storage.from(bucket);
    } catch {
      return { done: false };
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { error } = await storage.uploadToSignedUrl(link.path, link.token, file, { contentType: fileType(file) });
        if (!error) {
          uploadedRef.current = { doc_type: BILL_DOC_TYPE, path: link.path, file_name: file.name };
          return { done: true };
        }
      } catch {
        // Tried once more, then the lead goes without the bill.
      }
    }
    return { done: false };
  }

  /** The message of a 400 from the upload links: the file's own message, else the answer's message. */
  function uploadRefusal(body: PostResult["body"]) {
    const fields = body && typeof body.fields === "object" && body.fields !== null ? Object.values(body.fields) : [];
    const first = fields.find((text) => typeof text === "string" && text);
    if (typeof first === "string") return first;
    return typeof body?.message === "string" && body.message ? body.message : null;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!validate() || !bill) return;

    setSubmitError(null);
    setSubmitting(true);
    try {
      // A new submission when this is the first attempt or the bill changed since the last one.
      if (!submissionIdRef.current || lastBillRef.current !== bill) {
        submissionIdRef.current = newSubmissionId();
        uploadedRef.current = null;
      }
      lastBillRef.current = bill;
      const submissionId = submissionIdRef.current;

      if (!uploadedRef.current) {
        setUploading(true);
        const upload = await uploadBill(submissionId, bill);
        setUploading(false);
        if (upload.invalid) {
          const refusal = uploadRefusal(upload.invalid.body);
          if (refusal) {
            const next = { lightBill: refusal };
            setErrors(next);
            showFirst(next);
          } else {
            setSubmitError({ kind: "general" });
          }
          return;
        }
      }

      // "Referral number" always goes as the referral code, and also as the phone when it is a mobile number.
      const referralCode = referral.trim();
      const referralDigits = cleanPhone(referralCode);
      const referralPhone = referralDigits.length === 10 ? referralDigits : "";
      const customerPhone = cleanPhone(phone);
      const uploaded = uploadedRef.current;

      const answer = await postJson("/api/light-bill", {
        submission_id: submissionId,
        customer: { phone: customerPhone, pincode },
        referral: { code: referralCode, phone: referralPhone },
        documents: uploaded ? [uploaded] : [],
        meta: { ...buildMeta(), language: isGu ? "gu" : "en" },
        website,
      });

      if (isConfirmed(answer)) {
        setResult({
          billReceived: Boolean(uploaded),
          phone: spacedPhone(customerPhone),
          devSkipped: answer.body?.status === "skipped",
          testOk: answer.body?.status === "test-ok",
        });
        // A new form session gets a new submission id.
        submissionIdRef.current = null;
        uploadedRef.current = null;
        lastBillRef.current = null;
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (answer.status === 400) {
        showInvalid(answer.body);
      } else if (answer.status === 429) {
        setSubmitError({ kind: "rate" });
      } else {
        setSubmitError({ kind: "general" });
      }
    } catch {
      setSubmitError({ kind: "general" });
    } finally {
      setUploading(false);
      setSubmitting(false);
    }
  }

  /* ── The result ── */
  if (result) {
    const number = <strong>{result.phone}</strong>;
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
                  title={
                    result.billReceived
                      ? isGu
                        ? "લાઇટ બિલ મળી ગયું"
                        : "Light bill received"
                      : isGu
                        ? "નંબર મળી ગયો"
                        : "Number received"
                  }
                  action={
                    <>
                      {!result.billReceived && (
                        <Alert meaning="attention">
                          {isGu ? "તમારું બિલ અપલોડ થઈ શક્યું નથી. કૃપા કરીને તે અમને " : "Your bill could not be uploaded. Please send it to us on "}
                          <a
                            href={whatsappUrl(isGu ? "સોલેરિયમ માટે મારું લાઇટ બિલ" : "My light bill for Solarium")}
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
                      <Button variant="primary" size="lg" href="/#quotation">
                        {isGu ? "તમારું ક્વોટેશન મેળવો" : "Get your quotation"}
                        <ArrowRight className="ico" aria-hidden="true" />
                      </Button>
                    </>
                  }
                >
                  {/* A test run says so instead of thanking, so it is never mistaken for a real lead. */}
                  {result.testOk ? (
                    "Test OK: nothing was stored."
                  ) : result.billReceived ? (
                    isGu ? (
                      <>આભાર. અમારી ટીમ તમારું બિલ તપાસશે અને 24-48 કામકાજના કલાકોમાં {number} પર તમારો સંપર્ક કરશે.</>
                    ) : (
                      <>Thank you. Our team will check your bill and contact you on {number} within 24-48 working hours.</>
                    )
                  ) : isGu ? (
                    <>આભાર. અમારી ટીમ 24-48 કામકાજના કલાકોમાં {number} પર તમારો સંપર્ક કરશે.</>
                  ) : (
                    <>Thank you. Our team will contact you on {number} within 24-48 working hours.</>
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

  const pincodeDescribedBy = ["billPincode-help", errors.billPincode ? "billPincode-error" : null].filter(Boolean).join(" ");
  const referralDescribedBy = ["billReferral-help", errors.billReferral ? "billReferral-error" : null].filter(Boolean).join(" ");

  return (
    <>
      <TestModeBar />
      <Header />

      <main>
        <section className="section is-subtle book">
          <div className="wrap book-wrap bill-wrap">
            <div className="book-head">
              <Link href="/" className="link">
                <ArrowLeft className="ico" aria-hidden="true" />
                {isGu ? "મુખ્ય પૃષ્ઠ પર પાછા જાઓ" : "Back to home"}
              </Link>
              <div className="eyebrow">{isGu ? "સોલેરિયમ (Solarium)" : "Solarium"}</div>
              <h1 className="h-sec">{isGu ? "તમારું લાઇટ બિલ મોકલો" : "Submit your light bill"}</h1>
              <p className="muted">
                {isGu
                  ? "અમને તમારું નવીનતમ લાઇટ બિલ અને તમારો મોબાઇલ નંબર મોકલો. અમારી ટીમ તમારું બિલ તપાસશે અને સબસિડીની અરજી તથા તમારા ઘર માટે સોલર વિશે તમારો સંપર્ક કરશે."
                  : "Send us your latest light bill and your mobile number. Our team will check your bill and contact you about subsidy application and solar for your home."}
              </p>
            </div>

            <form onSubmit={submit} className="book-form">
              <div className="card book-card">
                <Field id="billPhone" label={isGu ? "મોબાઇલ નંબર" : "Mobile number"} required error={errors.billPhone}>
                  <Input
                    id="billPhone"
                    type="tel"
                    large
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={16}
                    invalid={Boolean(errors.billPhone)}
                    aria-describedby={errors.billPhone ? "billPhone-error" : undefined}
                    placeholder={isGu ? "10 અંકનો મોબાઇલ નંબર" : "10 digit mobile number"}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      clearError("billPhone");
                    }}
                  />
                </Field>

                <Field
                  id="billPincode"
                  label={isGu ? "PIN કોડ" : "PIN code"}
                  required
                  help={isGu ? "તમારા લાઇટ બિલ પરના સરનામાનો PIN કોડ." : "The PIN code of the address on your light bill."}
                  error={errors.billPincode}
                >
                  <Input
                    id="billPincode"
                    type="text"
                    large
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    invalid={Boolean(errors.billPincode)}
                    aria-describedby={pincodeDescribedBy}
                    placeholder={isGu ? "6 અંકનો PIN કોડ" : "6 digit PIN code"}
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                      clearError("billPincode");
                    }}
                  />
                </Field>

                <FileUpload
                  id="lightBill"
                  label={isGu ? "લાઇટ બિલ (નવીનતમ)" : "Light bill (latest)"}
                  required
                  hint={isGu ? "JPG, PNG અથવા PDF, 10 MB સુધી" : "JPG, PNG or PDF, up to 10 MB"}
                  accept={BILL_ACCEPT}
                  value={bill}
                  onChange={(file) => {
                    setBill(file);
                    clearError("lightBill");
                  }}
                  check={(file) => checkFile(file, BILL_ACCEPT, isGu, false)}
                  chooseLabel={isGu ? "અપલોડ કરવા માટે ક્લિક કરો" : "Click to upload"}
                  removeLabel={isGu ? "દૂર કરો" : "Remove"}
                  error={errors.lightBill}
                />

                <Field
                  id="billReferral"
                  label={isGu ? "રેફરલ નંબર" : "Referral number"}
                  help={
                    isGu
                      ? "વૈકલ્પિક. તમને મોકલનાર સોલેરિયમ પાર્ટનર અથવા સોલર મિત્રનો કોડ અથવા મોબાઇલ નંબર."
                      : "Optional. The code or mobile number of the Solarium partner or Solar Mitra who sent you."
                  }
                  error={errors.billReferral}
                >
                  <Input
                    id="billReferral"
                    large
                    maxLength={REFERRAL_MAX}
                    autoComplete="off"
                    invalid={Boolean(errors.billReferral)}
                    aria-describedby={referralDescribedBy}
                    value={referral}
                    onChange={(e) => {
                      setReferralTyped(e.target.value);
                      clearError("billReferral");
                    }}
                  />
                </Field>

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
                      ? "અમે તમારી વિનંતી સબમિટ કરી શક્યા નથી. કૃપા કરીને "
                      : "We could not submit your request. Please message us on WhatsApp at "}
                  <a {...WHATSAPP_LINK}>8003080020</a>
                  {isGu ? " પર WhatsApp કરો." : "."}
                  {submitError.detail ? ` ${submitError.detail}` : ""}
                </Alert>
              )}

              <div className="book-actions">
                <Button variant="primary" size="lg" type="submit" loading={submitting}>
                  {submitting
                    ? uploading
                      ? isGu
                        ? "તમારું બિલ અપલોડ થઈ રહ્યું છે…"
                        : "Uploading your bill…"
                      : isGu
                        ? "મોકલી રહ્યા છીએ…"
                        : "Submitting…"
                    : isGu
                      ? "લાઇટ બિલ મોકલો"
                      : "Submit Light Bill"}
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
