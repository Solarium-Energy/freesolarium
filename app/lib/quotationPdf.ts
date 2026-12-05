/* The quotation PDF, browser side: wait for the fonts, load the logo, the payment QR and the pictures of the
   chosen structure height, draw each page of the quotation on its own canvas, and wrap the pictures into an
   A4 PDF, one page each. On the order page opened through a campaign's link the head of page 1 also carries the
   campaign's logo and the English lines of its headline (app/lib/campaign.ts); the quotation sheet of the other
   pages takes a partner's mark from app/lib/partners.ts. A page is a picture, so its words cannot be tapped: the areas a page marks as links
   are laid over the picture as link annotations. The drawing itself is
   in pdf/quotation218.ts, built from the parts in pdf/pdfParts.ts with the values of pdf/pdfTheme.ts. */

import type { CampaignMark } from "./campaign";
import { pageSource } from "./leadClient";
import { partnerOf } from "./partners";
import { PAYMENT_QR_IMAGE } from "./payment";
import { QUOTATION_218_PAGES } from "./pdf/quotation218";
import type { LogoImage } from "./pdf/pdfParts";
import { PDF_FONTS, PDF_PAGE, PDF_SAMPLE_TEXT, PDF_TYPE } from "./pdf/pdfTheme";
import type { OrderDocumentKey, PaymentMode, QuotationFormData } from "./quotation";
import { structurePicturesFor } from "./structurePictures";

/* The page already loads both families. The PDF waits until every face it draws with is ready, with the
   characters outside plain ASCII, so the canvas does not draw them in another face. A slow network holds
   the PDF back for 4 seconds at most: then it is drawn with the fallbacks. */
const FONT_WAIT_MS = 4000;
let fontsReady: Promise<void> | null = null;

function loadPdfFonts(): Promise<void> {
  if (!fontsReady) {
    const faces = new Set(Object.values(PDF_TYPE).map((type) => `${type.weight} 16px ${PDF_FONTS[type.family]}`));
    const load = Promise.all([...faces].map((face) => document.fonts.load(face, PDF_SAMPLE_TEXT))).then(
      () => undefined,
      () => undefined
    );
    fontsReady = Promise.race([load, new Promise<void>((resolve) => window.setTimeout(resolve, FONT_WAIT_MS))]);
  }
  return fontsReady;
}

/** A picture of the site, such as the logo or the payment QR, or null when it cannot be loaded. A picture from
    another site (a campaign's logo on the CRM's storage) is asked for with CORS, so that drawing it leaves the
    canvas readable; a site that does not allow that gives no picture. */
function loadPicture(src: string, remote = false): Promise<LogoImage | null> {
  return new Promise((resolve) => {
    const image = new window.Image();
    if (remote) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image.naturalWidth > 0 ? { image, width: image.naturalWidth, height: image.naturalHeight } : null);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** An area of a page's picture that opens an address, in the pixels of that picture, from its top left. */
export type JpegPageLink = { x: number; y: number; width: number; height: number; url: string };

export type JpegPage = { dataUrl: string; width: number; height: number; links?: JpegPageLink[] };

/* A link of the PDF opens a web address and nothing else: https, in plain printable characters. In the file
   the address stands between brackets, so a bracket or a backslash inside it gets a backslash in front. */
const LINK_ADDRESS = /^https:\/\/[\x21-\x7e]+$/;
const pdfText = (value: string) => value.replace(/[\\()]/g, (character) => `\\${character}`);
const pdfNumber = (value: number) => String(Math.round(value * 100) / 100);

/** Wraps JPEG pictures into an A4 PDF (PDF 1.4), one page each, without a library. A page's links become
    link annotations over its picture. */
export function jpegPagesToPdfBlob(pages: JpegPage[]): Blob {
  const pageW = 595.28; // A4 width in pt
  const pageH = 841.89; // A4 height in pt
  const enc = new TextEncoder();

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };
  // Objects 1 and 2 are the catalog and the page tree. Page n (from 0) has its page, picture and content as
  // objects 3 + 3n, 4 + 3n and 5 + 3n. The links of all pages follow as one object each, in page order.
  const pageObject = (n: number) => 3 + 3 * n;
  let nextObject = pageObject(pages.length);
  const pageLinks = pages.map((page) =>
    (page.links ?? []).filter((link) => LINK_ADDRESS.test(link.url)).map((link) => ({ ...link, object: nextObject++ }))
  );

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  offsets.push(offset);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets.push(offset);
  const kids = pages.map((_, n) => `${pageObject(n)} 0 R`).join(" ");
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((page, n) => {
    const base64 = page.dataUrl.split(",")[1];
    const binaryStr = atob(base64);
    const jpegBytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      jpegBytes[i] = binaryStr.charCodeAt(i);
    }
    const p = pageObject(n);

    const annots = pageLinks[n].length > 0 ? ` /Annots [${pageLinks[n].map((link) => `${link.object} 0 R`).join(" ")}]` : "";
    offsets.push(offset);
    pushStr(
      `${p} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im${n} ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R${annots} >>\nendobj\n`
    );

    offsets.push(offset);
    pushStr(
      `${p + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr("\nendstream\nendobj\n");

    const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im${n} Do\nQ\n`;
    offsets.push(offset);
    pushStr(`${p + 2} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
  });

  // A link's area, from the pixels of its page's picture to the points of the page. The picture fills the
  // page, and a PDF counts upwards from the bottom left.
  pages.forEach((page, n) => {
    const sx = pageW / page.width;
    const sy = pageH / page.height;
    for (const link of pageLinks[n]) {
      const rect = [link.x * sx, pageH - (link.y + link.height) * sy, (link.x + link.width) * sx, pageH - link.y * sy];
      offsets.push(offset);
      pushStr(
        `${link.object} 0 obj\n<< /Type /Annot /Subtype /Link /Rect [${rect.map(pdfNumber).join(" ")}] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${pdfText(link.url)}) >> >>\nendobj\n`
      );
    }
  });

  const xrefStart = offset;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

/** Wraps one JPEG into a one-page A4 PDF. */
export function jpegDataUrlToPdfBlob(jpegDataUrl: string, imgW: number, imgH: number): Blob {
  return jpegPagesToPdfBlob([{ dataUrl: jpegDataUrl, width: imgW, height: imgH }]);
}

/** Draws the quotation and returns it as a PDF of its pages. With a mark (the order page's campaign), the head of
    page 1 has its logo and the English lines of its headline. Without the argument, the mark of the partner whose
    link the page's address carries, if any. Every other PDF is unchanged. */
export async function generateQuotationPdfBlob(
  data: QuotationFormData,
  paymentMode: PaymentMode | null,
  quoteNo: string | null,
  quoteDate: string,
  /** For an order: the documents that reached Solarium, ticked on page 2. Left out for a quotation. */
  documentsReceived?: readonly OrderDocumentKey[],
  /** The order page's campaign mark, or null for none. Left out: a partner's, from the page's address. */
  mark?: CampaignMark | null
): Promise<Blob> {
  await loadPdfFonts();
  const visitPartner = partnerOf(pageSource());
  const head: { logo: { src: string; remote: boolean } | null; lines: readonly string[] } | null =
    mark !== undefined
      ? mark && { logo: mark.logo, lines: mark.headline.en }
      : visitPartner && { logo: { src: visitPartner.logo.src, remote: false }, lines: visitPartner.headline.en };
  const pictures = structurePicturesFor(data.structureHeight);
  const [logo, qr, partnerLogo, structureQr, ...views] = await Promise.all([
    loadPicture("/images/solarium-logo.png"),
    loadPicture(PAYMENT_QR_IMAGE),
    head?.logo ? loadPicture(head.logo.src, head.logo.remote) : null,
    pictures ? loadPicture(pictures.qr) : null,
    ...(pictures ? pictures.views.map((view) => loadPicture(view)) : []),
  ]);
  const structure = pictures ? { views, qr: structureQr, video: pictures.video } : null;
  // The PDF is in English, so it takes the English lines of the headline.
  const partner = head ? { logo: partnerLogo, lines: head.lines } : null;

  const pages = QUOTATION_218_PAGES.map((drawPage) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(PDF_PAGE.width * PDF_PAGE.scale);
    canvas.height = Math.round(PDF_PAGE.height * PDF_PAGE.scale);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(PDF_PAGE.scale, PDF_PAGE.scale);
    const { links } = drawPage(ctx, { data, paymentMode, quoteNo, quoteDate, logo, qr, structure, documentsReceived, partner });
    // The page is drawn in its own units and stored as a picture that is PDF_PAGE.scale times as large.
    const scaled = links.map((link) => ({
      x: link.x * PDF_PAGE.scale,
      y: link.y * PDF_PAGE.scale,
      width: link.width * PDF_PAGE.scale,
      height: link.height * PDF_PAGE.scale,
      url: link.url,
    }));
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.95), width: canvas.width, height: canvas.height, links: scaled };
  });
  return jpegPagesToPdfBlob(pages);
}
