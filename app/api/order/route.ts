import { callCrm } from "../_lib/crm";
import {
  DISCOM_VALUES,
  DOC_TYPES,
  asObject,
  bool,
  hasKeys,
  measure,
  name,
  oneOf,
  phone,
  pincode,
  quoteNo,
  readMeta,
  readSubmissionId,
  text,
  type Errors,
  type Out,
} from "../_lib/fields";
import { invalidResponse, readLeadRequest, submitResponse } from "../_lib/request";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const QUESTION_KEY = /^[a-z0-9-]{2,40}$/;

/**
 * The order page: a lead with its order details, the number of the quotation the order is placed on, and
 * the documents that were already uploaded to the CRM's storage. Nothing is kept on this server.
 */
export async function POST(request: Request) {
  const read = await readLeadRequest(request, "order");
  if (read.response) return read.response;
  const body = read.body;

  const errors: Errors = {};
  const submissionId = readSubmissionId(body, errors);

  const customerIn = asObject(body.customer);
  const customer: Out = {};
  name(customerIn, "name", customer, errors, "customer.name");
  phone(customerIn, "phone", customer, errors, "customer.phone", true);
  const email = typeof customerIn.email === "string" ? customerIn.email.trim() : "";
  if (email) {
    if (email.length > 200 || !EMAIL_PATTERN.test(email)) errors["customer.email"] = "Enter a valid email address";
    else customer.email = email;
  } else if (customerIn.email !== undefined && customerIn.email !== null && typeof customerIn.email !== "string") {
    errors["customer.email"] = "Must be text";
  }
  text(customerIn, "city", 80, customer, errors, "customer.city");
  // The order page sends the village here. The CRM reads `city` as the district and fills it from the PIN code.
  text(customerIn, "address", 200, customer, errors, "customer.address");
  // The order page asks for the PIN code and does not send without one. Here a missing one is let through,
  // and one that is not a PIN code is refused, as on the light bill route.
  pincode(customerIn, "pincode", customer, errors, "customer.pincode", false);

  const orderIn = asObject(body.order);
  const order: Out = {};
  oneOf(orderIn, "discom", DISCOM_VALUES, order, errors, "order.discom");
  oneOf(orderIn, "project_type", ["Residential", "Commercial", "Industrial", "Other"], order, errors, "order.project_type");
  oneOf(orderIn, "loan_interest", ["Yes", "No", "Maybe"], order, errors, "order.loan_interest");
  bool(orderIn, "name_matches_bank", order, errors, "order.name_matches_bank");
  measure(orderIn, "shadow_free_length", 1000, order, errors, "order.shadow_free_length");
  measure(orderIn, "shadow_free_width", 1000, order, errors, "order.shadow_free_width");
  text(orderIn, "remarks", 2000, order, errors, "order.remarks");
  // The quote number the CRM gave for the quotation of the same submit: it ties the order to that quotation.
  quoteNo(orderIn, "quote_no", order, errors, "order.quote_no");
  // The answers to the questions of the campaign the page was opened through, only those answered (contract 1.6):
  // a yes-no question as "Yes" or "No", a choice as the option's English words, a text up to 200 characters.
  const answersIn = orderIn.campaign_answers;
  if (answersIn !== undefined && answersIn !== null) {
    if (!Array.isArray(answersIn) || answersIn.length > 3) {
      errors["order.campaign_answers"] = "A list of at most 3 answers";
    } else {
      const answers: Out[] = [];
      answersIn.forEach((entry, index) => {
        const answer = asObject(entry);
        const key = typeof answer.key === "string" ? answer.key.trim() : "";
        const value = typeof answer.value === "string" ? answer.value.trim().slice(0, 200) : "";
        if (!QUESTION_KEY.test(key)) errors[`order.campaign_answers.${index}.key`] = "Not a question of the campaign";
        else if (!value) errors[`order.campaign_answers.${index}.value`] = "Enter an answer";
        else answers.push({ key, value });
      });
      if (answers.length) order.campaign_answers = answers;
    }
  }

  const referralIn = asObject(body.referral);
  const referral: Out = {};
  text(referralIn, "name", 120, referral, errors, "referral.name");
  text(referralIn, "code", 40, referral, errors, "referral.code");
  phone(referralIn, "phone", referral, errors, "referral.phone", false);

  const documentsIn = Array.isArray(body.documents) ? body.documents : [];
  if (documentsIn.length > 12) errors.documents = "At most 12 documents";
  const documents: Out[] = [];
  documentsIn.slice(0, 12).forEach((entry, index) => {
    const doc = asObject(entry);
    const docType = typeof doc.doc_type === "string" ? doc.doc_type : "";
    const path = typeof doc.path === "string" ? doc.path.trim() : "";
    if (!(DOC_TYPES as readonly string[]).includes(docType)) {
      errors[`documents.${index}.doc_type`] = "Unknown document type";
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
  // The language the visitor read the page in, as on the light bill route.
  oneOf(asObject(body.meta), "language", ["en", "gu"], meta, errors, "meta.language");

  if (hasKeys(errors)) return invalidResponse("Check the highlighted fields", errors);

  const payload: Out = {
    channel: "website-order",
    submission_id: submissionId,
    customer,
  };
  if (hasKeys(order)) payload.order = order;
  if (hasKeys(referral)) payload.referral = referral;
  if (documents.length) payload.documents = documents;
  if (hasKeys(meta)) payload.meta = meta;
  if (body.test === true) payload.test = true;

  const result = await callCrm("submit", payload, { channel: "website-order", submissionId });
  return submitResponse(result);
}
