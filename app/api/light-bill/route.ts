import { callCrm } from "../_lib/crm";
import { asObject, hasKeys, oneOf, phone, pincode, readMeta, readSubmissionId, text, type Errors, type Out } from "../_lib/fields";
import { invalidResponse, readLeadRequest, submitResponse } from "../_lib/request";

const MAX_DOCUMENTS = 3;

/**
 * The light bill page: a mobile number, a PIN code, the light bill that was already uploaded
 * to the CRM's storage, and a referral number. Nothing is kept on this server.
 */
export async function POST(request: Request) {
  const read = await readLeadRequest(request, "light-bill");
  if (read.response) return read.response;
  const body = read.body;

  const errors: Errors = {};
  const submissionId = readSubmissionId(body, errors);

  // The page asks for no name: the phone and the PIN code are the customer's details. The page does not send
  // without a PIN code. Here one that is missing is let through, so a page that was opened before the field
  // came still sends its lead, and one that is not a PIN code is refused.
  const customerIn = asObject(body.customer);
  const customer: Out = {};
  phone(customerIn, "phone", customer, errors, "customer.phone", true);
  pincode(customerIn, "pincode", customer, errors, "customer.pincode", false);

  const referralIn = asObject(body.referral);
  const referral: Out = {};
  text(referralIn, "code", 40, referral, errors, "referral.code");
  phone(referralIn, "phone", referral, errors, "referral.phone", false);

  const documentsIn = Array.isArray(body.documents) ? body.documents : [];
  if (documentsIn.length > MAX_DOCUMENTS) errors.documents = `At most ${MAX_DOCUMENTS} documents`;
  const documents: Out[] = [];
  documentsIn.slice(0, MAX_DOCUMENTS).forEach((entry, index) => {
    const doc = asObject(entry);
    const docType = typeof doc.doc_type === "string" ? doc.doc_type : "";
    const path = typeof doc.path === "string" ? doc.path.trim() : "";
    if (docType !== "electricity-bill") {
      errors[`documents.${index}.doc_type`] = "Must be electricity-bill";
    }
    if (!path.startsWith(`intake/${submissionId}/`) || path.includes("..") || path.length > 300) {
      errors[`documents.${index}.path`] = "Path does not belong to this submission";
    }
    const out: Out = { doc_type: docType, path };
    const fileName = typeof doc.file_name === "string" ? doc.file_name.split(/[\\/]/).pop()?.trim().slice(0, 200) : "";
    if (fileName) out.file_name = fileName;
    documents.push(out);
  });

  const meta = readMeta(body, errors);
  // Contract 1.3: the language the visitor used, on this channel only.
  oneOf(asObject(body.meta), "language", ["en", "gu"], meta, errors, "meta.language");

  if (hasKeys(errors)) return invalidResponse("Check the highlighted fields", errors);

  const payload: Out = {
    channel: "website-bill",
    submission_id: submissionId,
    customer,
  };
  if (hasKeys(referral)) payload.referral = referral;
  if (documents.length) payload.documents = documents;
  if (hasKeys(meta)) payload.meta = meta;
  if (body.test === true) payload.test = true;

  const result = await callCrm("submit", payload, { channel: "website-bill", submissionId });
  return submitResponse(result);
}
