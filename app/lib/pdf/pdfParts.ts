/* The parts of a printed Solarium document, and the small helpers under them.

   A part draws at the current position of the document and moves it on by its own height. It takes its
   words and figures as arguments and holds none of its own, so a different document is a different list
   of parts with different content. All colours, type and sizes come from the theme. */

import { PDF_COLORS, PDF_CORNERS, PDF_FONTS, PDF_PAGE, PDF_TYPE, type PdfColor, type PdfTypeName } from "./pdfTheme";

type Ctx = CanvasRenderingContext2D;

/** An area of the page that opens an address when it is tapped or clicked, in the units of the page. */
export type PageLink = { x: number; y: number; width: number; height: number; url: string };

/** The document being drawn: the context, the left edge and width of the area, the current position. */
export type Doc = {
  ctx: Ctx;
  x: number;
  width: number;
  y: number;
  /** The lowest position a part may reach. */
  bottom: number;
  /** The links of the page. A part adds one for an area it drew; the PDF file gets them from finishPage. */
  links: PageLink[];
};

/** An image and its own size in pixels. */
export type LogoImage = { image: CanvasImageSource; width: number; height: number };

const ELLIPSIS = "…";

/* ---------- Helpers ---------- */

/** Paints the page and returns a document positioned at the top margin. */
export function newDoc(ctx: Ctx): Doc {
  ctx.fillStyle = PDF_COLORS.card;
  ctx.fillRect(0, 0, PDF_PAGE.width, PDF_PAGE.height);
  return {
    ctx,
    x: PDF_PAGE.marginX,
    width: PDF_PAGE.width - 2 * PDF_PAGE.marginX,
    y: PDF_PAGE.marginTop,
    bottom: PDF_PAGE.height - PDF_PAGE.marginBottom,
    links: [],
  };
}

/** Moves the document on by a fixed space. */
export function gap(doc: Doc, space: number = PDF_PAGE.blockGap) {
  doc.y += space;
}

/**
 * Checks that the last part ended above the bottom margin. In development an overflow throws, so it is
 * seen at once. In production the page is drawn anyway, so the download never breaks.
 */
export function finishPage(doc: Doc): { end: number; links: PageLink[] } {
  if (doc.y > doc.bottom && process.env.NODE_ENV !== "production") {
    throw new Error(`The document runs ${Math.ceil(doc.y - doc.bottom)} units past the bottom margin.`);
  }
  return { end: doc.y, links: doc.links };
}

/** The same document area, narrowed to a part of its width. Its links are the page's own. */
function area(doc: Doc, x: number, width: number): Doc {
  return { ctx: doc.ctx, x, width, y: doc.y, bottom: doc.bottom, links: doc.links };
}

export function setType(ctx: Ctx, style: PdfTypeName) {
  const type = PDF_TYPE[style];
  ctx.font = `${type.weight} ${type.size}px ${PDF_FONTS[type.family]}`;
}

export function measure(ctx: Ctx, value: string, style: PdfTypeName) {
  setType(ctx, style);
  return ctx.measureText(value).width;
}

export function drawText(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  style: PdfTypeName,
  tone: PdfColor,
  align: CanvasTextAlign = "left"
) {
  if (!value) return;
  setType(ctx, style);
  ctx.fillStyle = PDF_COLORS[tone];
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
}

/** The text as it fits a width: whole, or cut at the end of the width with an ellipsis. */
export function fitText(ctx: Ctx, value: string, style: PdfTypeName, maxWidth: number) {
  if (measure(ctx, value, style) <= maxWidth) return value;
  let low = 0;
  let high = value.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(value.slice(0, mid).trimEnd() + ELLIPSIS).width <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return value.slice(0, low).trimEnd() + ELLIPSIS;
}

/** The text broken into lines that fit a width, at the spaces. */
export function wrapText(ctx: Ctx, value: string, style: PdfTypeName, maxWidth: number) {
  setType(ctx, style);
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function hline(ctx: Ctx, x1: number, x2: number, y: number, tone: PdfColor, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.strokeStyle = PDF_COLORS[tone];
  ctx.lineWidth = width;
  ctx.stroke();
}

export function vline(ctx: Ctx, x: number, y1: number, y2: number, tone: PdfColor, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.strokeStyle = PDF_COLORS[tone];
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A box with rounded corners: a fill, an edge or both. `radii` follows the canvas order of the corners. */
export function roundedBox(
  ctx: Ctx,
  x: number,
  y: number,
  width: number,
  height: number,
  options: { fill?: PdfColor; stroke?: PdfColor; radii?: number | number[] }
) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, options.radii ?? PDF_CORNERS["corner-xs"]);
  if (options.fill) {
    ctx.fillStyle = PDF_COLORS[options.fill];
    ctx.fill();
  }
  if (options.stroke) {
    ctx.strokeStyle = PDF_COLORS[options.stroke];
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/** A tick box: empty with an `input` edge, or filled `primary` with its tick. */
export function tickBox(ctx: Ctx, x: number, y: number, ticked: boolean, size = 13) {
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, PDF_CORNERS["corner-3xs"]);
  ctx.fillStyle = PDF_COLORS[ticked ? "primary" : "card"];
  ctx.fill();
  ctx.strokeStyle = PDF_COLORS[ticked ? "primary" : "input"];
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (ticked) {
    ctx.beginPath();
    ctx.moveTo(x + size * 0.24, y + size * 0.53);
    ctx.lineTo(x + size * 0.43, y + size * 0.72);
    ctx.lineTo(x + size * 0.78, y + size * 0.3);
    ctx.strokeStyle = PDF_COLORS["primary-foreground"];
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
  }
}

/** A title bar across the top of a block, following the block's top corners. */
function titleBar(doc: Doc, title: string, note: string | undefined, fill: PdfColor, ink: PdfColor, noteInk: PdfColor) {
  const { ctx, x, width, y } = doc;
  const height = 26;
  const r = PDF_CORNERS["corner-xs"];
  roundedBox(ctx, x, y, width, height, { fill, radii: [r, r, 0, 0] });
  const noteWidth = note ? measure(ctx, note, "small") + 12 : 0;
  drawText(ctx, fitText(ctx, title, "heading", width - 20 - noteWidth), x + 10, y + 17, "heading", ink);
  if (note) drawText(ctx, note, x + width - 10, y + 16.5, "small", noteInk, "right");
  return height;
}

/** A label, then a line to write on that starts after the label's measured width, then the value on it. */
function fieldLine(ctx: Ctx, label: string, value: string, x: number, width: number, baseline: number) {
  drawText(ctx, label, x, baseline, "label", "muted-foreground");
  const lineStart = x + measure(ctx, label, "label") + 8;
  const lineEnd = x + width;
  // The line sits clear of the value's descenders.
  hline(ctx, lineStart, lineEnd, baseline + 4.5, "input");
  if (value) {
    drawText(ctx, fitText(ctx, value, "value", lineEnd - lineStart - 8), lineStart + 4, baseline, "value", "brand");
  }
}

/**
 * A prefix and a line to fill in, ending at `right`, with the value right-aligned on it. The line starts
 * no earlier than `minStart`, and never before the end of the text to its left (`textEnd`).
 */
function fillLine(
  ctx: Ctx,
  prefix: string,
  value: string | null,
  right: number,
  baseline: number,
  options: { minStart: number; textEnd: number; style: PdfTypeName }
) {
  const prefixWidth = measure(ctx, prefix, "body");
  const lineStart = Math.max(options.minStart, options.textEnd + prefixWidth + 12);
  drawText(ctx, prefix, lineStart - 5, baseline, "body", "muted-foreground", "right");
  hline(ctx, lineStart, right, baseline + 3.5, "input");
  if (value !== null && value !== "") {
    drawText(ctx, fitText(ctx, value, options.style, right - lineStart - 8), right - 4, baseline - 0.5, options.style, "brand", "right");
  }
}

/** Places parts side by side, with widths in proportion to their weights, and moves on below the tallest. */
export function SideBySide(doc: Doc, parts: { weight: number; draw: (part: Doc) => void }[], space: number = PDF_PAGE.blockGap) {
  const total = parts.reduce((sum, part) => sum + part.weight, 0);
  const available = doc.width - space * (parts.length - 1);
  let x = doc.x;
  let lowest = doc.y;
  for (const part of parts) {
    const width = (available * part.weight) / total;
    const sub = area(doc, x, width);
    part.draw(sub);
    lowest = Math.max(lowest, sub.y);
    x += width + space;
  }
  doc.y = lowest;
}

/* ---------- Parts ---------- */

export type DocHeaderContent = {
  /** The logo, or null to write the fallback name in its place. */
  logo: LogoImage | null;
  fallbackName: string;
  /** The scheme beside the logo, one entry per line. */
  scheme: string[];
  /** A small line above the title, with the sun dot in front of it. Without it the title stands alone,
      in the middle of the header's height, level with the logo and the scheme. */
  eyebrow?: string;
  title: string;
  /** Reference fields on the right, such as the quote number and the date. */
  refs: { label: string; value: string }[];
  /** A partner's mark at the right end, in the place of the reference fields: the lines of its headline and,
      right of them, its logo (null when it could not be loaded: then the lines stand alone). The lines are
      written as they are, never cut: the title gives way to them. */
  partner?: { logo: LogoImage | null; lines: readonly string[] } | null;
};

/** The head of a document: logo, scheme line, an optional eyebrow and the title, reference fields, a hairline under it.
    It is the same height with or without the eyebrow, so what follows it stays where it is. */
export function DocHeader(doc: Doc, content: DocHeaderContent) {
  const { ctx, x, width, y } = doc;
  const logoHeight = 34;
  const middle = y + logoHeight / 2;

  // The logo, unchanged, with clear space after it.
  let cursor = x;
  if (content.logo) {
    const logoWidth = (content.logo.width / content.logo.height) * logoHeight;
    ctx.drawImage(content.logo.image, x, y, logoWidth, logoHeight);
    cursor += logoWidth;
  } else {
    drawText(ctx, content.fallbackName, x, middle + 8, "title", "foreground");
    cursor += measure(ctx, content.fallbackName, "title");
  }
  cursor += 16;
  vline(ctx, cursor, y + 2, y + logoHeight - 2, "border");
  cursor += 12;

  // The scheme line, text only.
  const schemeTop = middle - ((content.scheme.length - 1) * 11) / 2 + 3;
  let schemeWidth = 0;
  content.scheme.forEach((line, index) => {
    drawText(ctx, line, cursor, schemeTop + index * 11, "smallStrong", "foreground");
    schemeWidth = Math.max(schemeWidth, measure(ctx, line, "smallStrong"));
  });
  cursor += schemeWidth + 14;
  vline(ctx, cursor, y + 2, y + logoHeight - 2, "border");
  cursor += 14;

  // The right end: a partner's mark or the reference fields.
  let refsX = x + width - 170;
  if (content.partner) {
    // The logo is higher than Solarium's, centred on the same middle and reaching a little into the top
    // margin, so its small letters keep their shape. It is a large picture drawn small: the best smoothing
    // keeps its fine rings clean. The headline's lines end left of it, centred on the middle as a block.
    const markHeight = 50;
    let right = x + width;
    if (content.partner.logo) {
      const markWidth = (content.partner.logo.width / content.partner.logo.height) * markHeight;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(content.partner.logo.image, right - markWidth, middle - markHeight / 2, markWidth, markHeight);
      ctx.restore();
      right -= markWidth + 10;
    }
    const lineHeight = 14;
    const firstBaseline = middle + 4 - ((content.partner.lines.length - 1) * lineHeight) / 2;
    let linesWidth = 0;
    content.partner.lines.forEach((line, index) => {
      drawText(ctx, line, right, firstBaseline + index * lineHeight, "heading", "foreground", "right");
      linesWidth = Math.max(linesWidth, measure(ctx, line, "heading"));
    });
    refsX = right - linesWidth;
  } else {
    const refsWidth = x + width - refsX;
    content.refs.forEach((ref, index) => {
      fieldLine(ctx, ref.label, ref.value, refsX, refsWidth, y + 11 + index * 21);
    });
  }

  // The eyebrow, with the sun dot in front of it, and the title under it. Without an eyebrow the title's
  // baseline sits so that the title is centred on the middle of the logo.
  const titleWidth = refsX - 20 - cursor;
  if (content.eyebrow) {
    ctx.beginPath();
    ctx.arc(cursor + 2.5, y + 7.5, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = PDF_COLORS.sun;
    ctx.fill();
    drawText(ctx, fitText(ctx, content.eyebrow, "eyebrow", titleWidth - 11), cursor + 11, y + 11, "eyebrow", "brand");
    drawText(ctx, fitText(ctx, content.title, "title", titleWidth), cursor, y + 34, "title", "foreground");
  } else {
    drawText(ctx, fitText(ctx, content.title, "title", titleWidth), cursor, middle + 8.5, "title", "foreground");
  }

  const height = 46;
  hline(ctx, x, x + width, y + height, "border");
  doc.y = y + height + 1;
}

/** A label and a value written on a line. `plain` writes the label alone, as text, with no line. */
export type Field = { label: string; value: string; span?: number; plain?: boolean };

/** Rows of a label and a written value on a line, one or more fields per row. */
export function FieldRows(doc: Doc, rows: Field[][], options: { rowHeight?: number; space?: number } = {}) {
  const { ctx, x, width } = doc;
  const rowHeight = options.rowHeight ?? 24;
  const space = options.space ?? 16;
  for (const row of rows) {
    const spans = row.reduce((sum, field) => sum + (field.span ?? 1), 0);
    const available = width - space * (row.length - 1);
    let fx = x;
    for (const field of row) {
      const fieldWidth = (available * (field.span ?? 1)) / spans;
      if (field.plain) drawText(ctx, field.label, fx, doc.y + 16, "label", "muted-foreground");
      else fieldLine(ctx, field.label, field.value, fx, fieldWidth, doc.y + 16);
      fx += fieldWidth + space;
    }
    doc.y += rowHeight;
  }
}

export type Option = { label: string; price: string; ticked: boolean; included?: boolean };
export type OptionBoxContent = { title: string; note?: string; columns: number; options: Option[] };

/** A titled box of tick options, each with a price, in one or more columns (filled row by row). */
export function OptionBox(doc: Doc, content: OptionBoxContent) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const rowHeight = 26;
  const barHeight = titleBar(doc, content.title, content.note, "primary", "primary-foreground", "primary-foreground");
  const rows = Math.ceil(content.options.length / content.columns);
  const columnWidth = width / content.columns;
  const bodyTop = top + barHeight;

  content.options.forEach((option, index) => {
    const column = index % content.columns;
    const row = Math.floor(index / content.columns);
    const cx = x + column * columnWidth;
    const ry = bodyTop + row * rowHeight;
    tickBox(ctx, cx + 10, ry + 6.5, option.ticked);
    const priceWidth = measure(ctx, option.price, "value");
    drawText(ctx, fitText(ctx, option.label, "label", columnWidth - 48 - priceWidth), cx + 30, ry + 17, "label", "foreground");
    drawText(ctx, option.price, cx + columnWidth - 10, ry + 17, "value", option.included ? "status-positive-fg" : "foreground", "right");
  });
  for (let row = 1; row < rows; row += 1) hline(ctx, x, x + width, bodyTop + row * rowHeight, "border");
  for (let column = 1; column < content.columns; column += 1) {
    vline(ctx, x + column * columnWidth, bodyTop, bodyTop + rows * rowHeight, "border");
  }
  const height = barHeight + rows * rowHeight;
  roundedBox(ctx, x, top, width, height, { stroke: "border" });
  doc.y = top + height;
}

export type PriceRow = { label: string; amount: string; tone?: "plain" | "less" | "strong" };
export type FillRow = { label: string; prefix: string; value: string | null };
export type PriceBlockContent = {
  title: string;
  note?: string;
  /** Rows of label and amount on the left. */
  left: PriceRow[];
  /** Rows with a line to fill in on the right. */
  right: FillRow[];
  /** The total, under the right-hand rows. */
  total: FillRow;
};

/** A titled block: rows of label and amount on the left, rows to fill in and the total on the right. */
export function PriceBlock(doc: Doc, content: PriceBlockContent) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const rowHeight = 24;
  const barHeight = titleBar(doc, content.title, content.note, "muted", "foreground", "muted-foreground");
  const bodyTop = top + barHeight;
  const half = width / 2;
  const bodyHeight = Math.max(content.left.length * rowHeight, content.right.length * rowHeight + 40);
  hline(ctx, x, x + width, bodyTop, "border");

  // Left: label and amount.
  content.left.forEach((row, index) => {
    const ry = bodyTop + index * rowHeight;
    if (index > 0) hline(ctx, x, x + half, ry, "border");
    const strong = row.tone === "strong";
    drawText(ctx, row.label, x + 10, ry + 16, strong ? "labelStrong" : "body", "foreground");
    drawText(ctx, row.amount, x + half - 12, ry + 16, "value", row.tone === "less" ? "status-positive-fg" : "foreground", "right");
  });

  // Right: rows to fill in, then the total.
  const rx = x + half;
  content.right.forEach((row, index) => {
    const ry = bodyTop + index * rowHeight;
    if (index > 0) hline(ctx, rx, x + width, ry, "border");
    drawText(ctx, row.label, rx + 12, ry + 16, "body", "foreground");
    fillLine(ctx, row.prefix, row.value, x + width - 10, ry + 16, {
      minStart: x + width - 98,
      textEnd: rx + 12 + measure(ctx, row.label, "body"),
      style: "value",
    });
  });
  const totalTop = bodyTop + content.right.length * rowHeight;
  const totalHeight = bodyTop + bodyHeight - totalTop;
  ctx.fillStyle = PDF_COLORS.muted;
  ctx.fillRect(rx, totalTop, half, totalHeight - 0.5);
  hline(ctx, rx, x + width, totalTop, "foreground");
  const totalBaseline = totalTop + totalHeight / 2 + 5;
  drawText(ctx, content.total.label, rx + 12, totalBaseline, "labelStrong", "foreground");
  fillLine(ctx, content.total.prefix, content.total.value, x + width - 10, totalBaseline, {
    minStart: x + width - 98,
    textEnd: rx + 12 + measure(ctx, content.total.label, "labelStrong"),
    style: "figure",
  });

  vline(ctx, rx, bodyTop, bodyTop + bodyHeight, "border");
  const height = barHeight + bodyHeight;
  roundedBox(ctx, x, top, width, height, { stroke: "border" });
  doc.y = top + height;
}

export type PayRow = {
  label: string;
  /** A fine line under the label. When there is one, the line to fill in sits on it. */
  hint?: string;
  /** A fixed value at the end of the row. */
  value?: string;
  /** A line to fill in, with its prefix and this customer's value (null leaves it blank). */
  fill?: { prefix: string; value: string | null };
};
export type PayColumn = {
  name: string;
  /** The mode the customer chose: ticked, on the `selected` ground with a sun bar. */
  chosen: boolean;
  rows: PayRow[];
  /** The net cost, in the row across all columns. */
  net: { label: string; hint: string; prefix: string; value: string | null };
};
export type PaymentColumnsContent = {
  title: string;
  note?: string;
  columns: PayColumn[];
  /** Fields to fill in, in a closing row across the block. */
  closing: { label: string }[];
};

/** A titled block with one column per payment mode, the net cost row across all columns, and a closing row. */
export function PaymentColumns(doc: Doc, content: PaymentColumnsContent) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const barHeight = titleBar(doc, content.title, content.note, "muted", "foreground", "muted-foreground");
  const columnWidth = width / content.columns.length;
  const rowHeight = (row: PayRow) => (row.hint ? 40 : 26);

  // The names of the modes.
  const namesTop = top + barHeight;
  const namesHeight = 28;
  ctx.fillStyle = PDF_COLORS.subtle;
  ctx.fillRect(x, namesTop, width, namesHeight);
  content.columns.forEach((column, index) => {
    const cx = x + index * columnWidth;
    if (column.chosen) {
      ctx.fillStyle = PDF_COLORS.selected;
      ctx.fillRect(cx, namesTop, columnWidth, namesHeight);
      ctx.fillStyle = PDF_COLORS.sun;
      ctx.fillRect(cx, namesTop, 3, namesHeight);
    }
    tickBox(ctx, cx + 10, namesTop + 7.5, column.chosen);
    drawText(ctx, fitText(ctx, column.name, "heading", columnWidth - 40), cx + 30, namesTop + 18, "heading", "foreground");
  });
  hline(ctx, x, x + width, namesTop, "border");
  hline(ctx, x, x + width, namesTop + namesHeight, "border");

  // The rows of each mode.
  const bodyTop = namesTop + namesHeight;
  const bodyHeight = Math.max(...content.columns.map((column) => column.rows.reduce((sum, row) => sum + rowHeight(row), 0))) + 4;
  content.columns.forEach((column, index) => {
    const cx = x + index * columnWidth;
    const right = cx + columnWidth - 10;
    let ry = bodyTop;
    column.rows.forEach((row, rowIndex) => {
      if (rowIndex > 0) hline(ctx, cx + 10, right, ry, "border");
      const valueWidth = row.value ? measure(ctx, row.value, "value") + 8 : 0;
      const label = fitText(ctx, row.label, "label", columnWidth - 20 - valueWidth);
      drawText(ctx, label, cx + 10, ry + 16, "label", "foreground");
      if (row.value) drawText(ctx, row.value, right, ry + 16, "value", "foreground", "right");
      if (row.hint) drawText(ctx, row.hint, cx + 10, ry + 29, "small", "muted-foreground");
      if (row.fill) {
        const baseline = row.hint ? ry + 29 : ry + 16;
        const textEnd = cx + 10 + (row.hint ? measure(ctx, row.hint, "small") : measure(ctx, label, "label"));
        fillLine(ctx, row.fill.prefix, row.fill.value, right, baseline, { minStart: cx + 132, textEnd, style: "value" });
      }
      ry += rowHeight(row);
    });
  });

  // The net cost across all columns.
  const netTop = bodyTop + bodyHeight;
  const netHeight = 40;
  ctx.fillStyle = PDF_COLORS.muted;
  ctx.fillRect(x, netTop, width, netHeight);
  hline(ctx, x, x + width, netTop, "foreground");
  content.columns.forEach((column, index) => {
    const cx = x + index * columnWidth;
    drawText(ctx, column.net.label, cx + 10, netTop + 16, "labelStrong", "foreground");
    drawText(ctx, column.net.hint, cx + 10, netTop + 31, "small", "muted-foreground");
    fillLine(ctx, column.net.prefix, column.net.value, cx + columnWidth - 10, netTop + 31, {
      minStart: cx + 132,
      textEnd: cx + 10 + measure(ctx, column.net.hint, "small"),
      style: "figure",
    });
  });
  for (let index = 1; index < content.columns.length; index += 1) {
    vline(ctx, x + index * columnWidth, namesTop, netTop + netHeight, "border");
  }

  // The closing row of fields.
  const closingTop = netTop + netHeight;
  hline(ctx, x, x + width, closingTop, "border");
  const closingHeight = 30;
  const fieldSpace = 24;
  const fieldWidth = (width - 20 - fieldSpace * (content.closing.length - 1)) / content.closing.length;
  content.closing.forEach((field, index) => {
    fieldLine(ctx, field.label, "", x + 10 + index * (fieldWidth + fieldSpace), fieldWidth, closingTop + 19);
  });

  const height = closingTop + closingHeight - top;
  roundedBox(ctx, x, top, width, height, { stroke: "border" });
  doc.y = top + height;
}

/** A heading and a list of notes, each wrapped inside the page. */
export function Notes(doc: Doc, content: { heading: string; items: string[] }) {
  const { ctx, x, width } = doc;
  const lineHeight = 12.5;
  drawText(ctx, content.heading, x, doc.y + 11, "heading", "foreground");
  let y = doc.y + 11 + 15;
  for (const item of content.items) {
    drawText(ctx, "•", x + 1, y, "small", "muted-foreground");
    for (const line of wrapText(ctx, item, "small", width - 12)) {
      drawText(ctx, line, x + 12, y, "small", "muted-foreground");
      y += lineHeight;
    }
    y += 2;
  }
  doc.y = y - lineHeight + 4;
}

/** A titled box with tick items in a row, wrapping onto more rows when they do not fit. */
export function CheckList(doc: Doc, content: { title: string; items: { label: string; ticked: boolean }[] }) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  drawText(ctx, content.title, x + 12, top + 18, "heading", "foreground");
  const itemHeight = 20;
  let ix = x + 12;
  let iy = top + 28;
  for (const item of content.items) {
    const itemWidth = 17 + measure(ctx, item.label, "body");
    if (ix + itemWidth > x + width - 12 && ix > x + 12) {
      ix = x + 12;
      iy += itemHeight;
    }
    tickBox(ctx, ix, iy, item.ticked, 12);
    drawText(ctx, item.label, ix + 17, iy + 10, "body", "foreground");
    ix += itemWidth + 22;
  }
  const height = iy + itemHeight + 2 - top;
  roundedBox(ctx, x, top, width, height, { stroke: "border" });
  doc.y = top + height;
}

/** Lines to sign on, side by side, each with its caption under it. */
export function SignatureLines(doc: Doc, content: { lines: { caption: string; span?: number }[]; space?: number }) {
  const { ctx, x, width } = doc;
  const space = content.space ?? 50;
  const spans = content.lines.reduce((sum, line) => sum + (line.span ?? 1), 0);
  const available = width - space * (content.lines.length - 1);
  let lx = x;
  for (const line of content.lines) {
    const lineWidth = (available * (line.span ?? 1)) / spans;
    hline(ctx, lx, lx + lineWidth, doc.y, "input");
    drawText(ctx, line.caption, lx, doc.y + 15, "label", "muted-foreground");
    lx += lineWidth + space;
  }
  doc.y += 20;
}

/** A dark band with a few figures and their captions. */
export function StatBand(doc: Doc, content: { stats: { value: string; caption: string }[] }) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const height = 56;
  roundedBox(ctx, x, top, width, height, { fill: "sky-top" });
  const statWidth = width / content.stats.length;
  content.stats.forEach((stat, index) => {
    const sx = x + index * statWidth;
    if (index > 0) vline(ctx, sx, top + 12, top + height - 12, "glass-line");
    drawText(ctx, stat.value, sx + statWidth / 2, top + 27, "figure", "on-dark", "center");
    drawText(ctx, stat.caption, sx + statWidth / 2, top + 43, "small", "on-dark-muted", "center");
  });
  doc.y = top + height;
}

/* ---------- Parts of a generated document: made for a screen, nothing to fill in by hand ---------- */

export type AmountRow = { label: string; note?: string; amount: string; tone?: "plain" | "less" | "strong" };

const amountRowHeight = (row: AmountRow) => (row.note ? 34 : 24);

/** Rows of a label, with a fine note under it, and an amount on the right. Returns the height drawn. */
function amountRows(doc: Doc, rows: AmountRow[], top: number, ink: PdfColor, soft: PdfColor) {
  const { ctx, x, width } = doc;
  let y = top;
  rows.forEach((row, index) => {
    if (index > 0) hline(ctx, x + 10, x + width - 10, y, "border");
    const strong = row.tone === "strong";
    const amountWidth = measure(ctx, row.amount, "value") + 16;
    drawText(ctx, fitText(ctx, row.label, strong ? "labelStrong" : "body", width - 20 - amountWidth), x + 10, y + 16, strong ? "labelStrong" : "body", ink);
    if (row.note) drawText(ctx, row.note, x + 10, y + 28, "small", soft);
    const tone: PdfColor = row.tone === "less" ? "status-positive-fg" : ink;
    drawText(ctx, row.amount, x + width - 10, y + 16, "value", tone, "right");
    y += amountRowHeight(row);
  });
  return y - top;
}

/**
 * A titled block of amounts. `positive` draws it on the positive ground (`status-positive-bg`, text in
 * `status-positive-fg`), for money that comes back: its title says what it is, the colour only supports it.
 * A footnote stands under the rows, inside the block.
 */
export function AmountBlock(doc: Doc, content: { title: string; rows: AmountRow[]; footnote?: string; positive?: boolean }) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const positive = Boolean(content.positive);
  const ink: PdfColor = positive ? "status-positive-fg" : "foreground";
  const soft: PdfColor = positive ? "status-positive-fg" : "muted-foreground";
  const rowsHeight = content.rows.reduce((sum, row) => sum + amountRowHeight(row), 0);
  const footHeight = content.footnote ? 22 : 0;
  const height = 26 + rowsHeight + footHeight + 4;
  if (positive) roundedBox(ctx, x, top, width, height, { fill: "status-positive-bg" });
  titleBar(doc, content.title, undefined, positive ? "status-positive-bg" : "muted", ink, soft);
  hline(ctx, x, x + width, top + 26, positive ? "status-positive-fg" : "border", positive ? 0.6 : 1);
  amountRows(doc, content.rows, top + 26, ink, soft);
  if (content.footnote) {
    drawText(ctx, fitText(ctx, content.footnote, "small", width - 20), x + 10, top + 26 + rowsHeight + 15, "small", soft);
  }
  roundedBox(ctx, x, top, width, height, { stroke: positive ? "status-positive-bg" : "border" });
  doc.y = top + height;
}

/** One total row: a label with its note, and the amount in the display face, on `muted` under a strong rule.
    `amountNote` is a few words after the amount, in the label face, such as "+ interest". */
export function TotalRow(doc: Doc, content: { label: string; note?: string; amount: string; amountNote?: string }) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const height = 44;
  const r = PDF_CORNERS["corner-xs"];
  roundedBox(ctx, x, top, width, height, { fill: "muted", radii: [0, 0, r, r] });
  hline(ctx, x, x + width, top, "foreground");
  drawText(ctx, content.label, x + 10, top + 19, "labelStrong", "foreground");
  if (content.note) drawText(ctx, content.note, x + 10, top + 33, "small", "muted-foreground");
  let amountRight = x + width - 10;
  if (content.amountNote) {
    drawText(ctx, content.amountNote, amountRight, top + 30, "labelStrong", "foreground", "right");
    amountRight -= measure(ctx, content.amountNote, "labelStrong") + 5;
  }
  drawText(ctx, content.amount, amountRight, top + 30, "figure", "foreground", "right");
  doc.y = top + height;
}

/**
 * The payment terms of the chosen mode: its name on the `selected` ground with a sun bar and a tick, its rows,
 * the net cost as a total row, and a footnote.
 */
export function TermsBlock(
  doc: Doc,
  content: { title: string; mode: string; rows: AmountRow[]; total: { label: string; note?: string; amount: string; amountNote?: string }; footnote: string }
) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  titleBar(doc, content.title, undefined, "muted", "foreground", "muted-foreground");
  const modeTop = top + 26;
  const modeHeight = 28;
  ctx.fillStyle = PDF_COLORS.selected;
  ctx.fillRect(x, modeTop, width, modeHeight);
  ctx.fillStyle = PDF_COLORS.sun;
  ctx.fillRect(x, modeTop, 3, modeHeight);
  tickBox(ctx, x + 10, modeTop + 7.5, true);
  drawText(ctx, fitText(ctx, content.mode, "heading", width - 40), x + 30, modeTop + 18, "heading", "foreground");
  hline(ctx, x, x + width, modeTop, "border");
  hline(ctx, x, x + width, modeTop + modeHeight, "border");
  const rowsHeight = amountRows(doc, content.rows, modeTop + modeHeight, "foreground", "muted-foreground");
  const totalTop = modeTop + modeHeight + rowsHeight;
  const sub = area(doc, x, width);
  sub.y = totalTop;
  TotalRow(sub, content.total);
  drawText(ctx, fitText(ctx, content.footnote, "small", width - 20), x + 10, sub.y + 15, "small", "muted-foreground");
  const height = sub.y + 22 - top;
  roundedBox(ctx, x, top, width, height, { stroke: "border" });
  doc.y = top + height;
}

/**
 * The payment QR on the left, on a white square with a white margin and its caption under it, the company's
 * bank details in a table on the right, and a note under both. The QR keeps its own proportions.
 */
export function PaymentDetails(
  doc: Doc,
  content: { qr: LogoImage | null; qrCaption: string; title: string; rows: readonly { label: string; value: string }[]; note: string }
) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const qrSize = 120;
  const margin = 8;
  const square = qrSize + 2 * margin;
  roundedBox(ctx, x, top, square, square, { fill: "card", stroke: "border" });
  if (content.qr) {
    const scale = Math.min(qrSize / content.qr.width, qrSize / content.qr.height);
    const w = content.qr.width * scale;
    const h = content.qr.height * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(content.qr.image, x + margin + (qrSize - w) / 2, top + margin + (qrSize - h) / 2, w, h);
  }
  drawText(ctx, content.qrCaption, x + square / 2, top + square + 15, "label", "muted-foreground", "center");

  const tx = x + square + 20;
  const tw = width - square - 20;
  const table = area(doc, tx, tw);
  table.y = top;
  titleBar(table, content.title, undefined, "muted", "foreground", "muted-foreground");
  const rowHeight = 22;
  content.rows.forEach((row, index) => {
    const ry = top + 26 + index * rowHeight;
    hline(ctx, tx, tx + tw, ry, "border");
    drawText(ctx, row.label, tx + 10, ry + 15, "label", "muted-foreground");
    drawText(ctx, fitText(ctx, row.value, "value", tw - 140), tx + 130, ry + 15, "value", "foreground");
  });
  const tableHeight = 26 + content.rows.length * rowHeight;
  roundedBox(ctx, tx, top, tw, tableHeight, { stroke: "border" });

  const blockBottom = Math.max(top + square + 20, top + tableHeight);
  drawText(ctx, content.note, x, blockBottom + 16, "labelStrong", "foreground");
  doc.y = blockBottom + 22;
}

/** A table with a header row and rows whose cells wrap inside their column. Columns take widths by weight. */
export function DataTable(doc: Doc, content: { columns: { label: string; weight: number }[]; rows: string[][] }) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const total = content.columns.reduce((sum, column) => sum + column.weight, 0);
  const widths = content.columns.map((column) => (width * column.weight) / total);
  const lefts = widths.map((_, index) => x + widths.slice(0, index).reduce((sum, w) => sum + w, 0));
  const lineHeight = 12;
  const headHeight = 26;
  const r = PDF_CORNERS["corner-xs"];
  roundedBox(ctx, x, top, width, headHeight, { fill: "muted", radii: [r, r, 0, 0] });
  content.columns.forEach((column, index) => {
    drawText(ctx, fitText(ctx, column.label, "heading", widths[index] - 16), lefts[index] + 8, top + 17, "heading", "foreground");
  });
  let y = top + headHeight;
  for (const row of content.rows) {
    const cells = row.map((cell, index) => wrapText(ctx, cell, index === 0 ? "label" : "body", widths[index] - 16));
    const height = Math.max(24, Math.max(...cells.map((lines) => lines.length)) * lineHeight + 12);
    hline(ctx, x, x + width, y, "border");
    cells.forEach((lines, index) => {
      lines.forEach((line, n) => {
        drawText(ctx, line, lefts[index] + 8, y + 15.5 + n * lineHeight, index === 0 ? "label" : "body", "foreground");
      });
    });
    y += height;
  }
  for (let index = 1; index < content.columns.length; index += 1) vline(ctx, lefts[index], top, y, "border");
  roundedBox(ctx, x, top, width, y - top, { stroke: "border" });
  doc.y = y;
}

/** A small head for a following page: the logo, a title, and reference values on the right. */
export function PageHeader(doc: Doc, content: { logo: LogoImage | null; fallbackName: string; title: string; refs: { label: string; value: string }[] }) {
  const { ctx, x, width, y } = doc;
  const logoHeight = 26;
  let cursor = x;
  if (content.logo) {
    const logoWidth = (content.logo.width / content.logo.height) * logoHeight;
    ctx.drawImage(content.logo.image, x, y, logoWidth, logoHeight);
    cursor += logoWidth;
  } else {
    drawText(ctx, content.fallbackName, x, y + 20, "figure", "foreground");
    cursor += measure(ctx, content.fallbackName, "figure");
  }
  cursor += 14;
  vline(ctx, cursor, y + 2, y + logoHeight - 2, "border");
  cursor += 14;
  drawText(ctx, content.title, cursor, y + 19, "figure", "foreground");
  let right = x + width;
  for (const ref of [...content.refs].reverse()) {
    drawText(ctx, ref.value, right, y + 17, "value", "brand", "right");
    right -= measure(ctx, ref.value, "value") + 6;
    drawText(ctx, ref.label, right, y + 17, "label", "muted-foreground", "right");
    right -= measure(ctx, ref.label, "label") + 16;
  }
  const height = 36;
  hline(ctx, x, x + width, y + height, "border");
  doc.y = y + height + 1;
}

/** A line at the foot of the page, under everything else. */
export function FootLine(doc: Doc, text: string) {
  drawText(doc.ctx, text, doc.x + doc.width / 2, doc.bottom, "small", "muted-foreground", "center");
  // Nothing may be drawn below the line above it.
  doc.bottom -= 18;
}

/**
 * Numbered clauses of legal text: each clause's name in the strong small style, its text in the small style
 * on the same line, wrapped inside the page under an indent.
 */
export function TermsClauses(doc: Doc, content: { clauses: { name: string; text: string }[] }) {
  const { ctx, x, width } = doc;
  const indent = 18;
  const lineHeight = 12.5;
  const textWidth = width - indent;
  let y = doc.y + 9;
  content.clauses.forEach((clause, index) => {
    drawText(ctx, `${index + 1}.`, x, y, "smallStrong", "foreground");
    const words = [
      ...clause.name.split(" ").map((word) => ({ word, style: "smallStrong" as const })),
      ...clause.text.split(" ").map((word) => ({ word, style: "small" as const })),
    ];
    const space = measure(ctx, " ", "small");
    let cursor = 0;
    for (const { word, style } of words) {
      const wordWidth = measure(ctx, word, style);
      if (cursor > 0 && cursor + space + wordWidth > textWidth) {
        y += lineHeight;
        cursor = 0;
      }
      const at = cursor === 0 ? 0 : cursor + space;
      drawText(ctx, word, x + indent + at, y, style, "foreground");
      cursor = at + wordWidth;
    }
    y += lineHeight + 4;
  });
  // The baseline of the last line, plus room for its descenders.
  doc.y = y - lineHeight;
}

/** A table of a label and a value per row, with a hairline between the two columns. */
export function KeyValueTable(doc: Doc, content: { rows: readonly { label: string; value: string }[]; labelWidth?: number }) {
  const { ctx, x, width } = doc;
  const top = doc.y;
  const rowHeight = 24;
  const labelWidth = content.labelWidth ?? 170;
  content.rows.forEach((row, index) => {
    const ry = top + index * rowHeight;
    if (index > 0) hline(ctx, x, x + width, ry, "border");
    drawText(ctx, row.label, x + 10, ry + 16, "label", "muted-foreground");
    drawText(ctx, fitText(ctx, row.value, "body", width - labelWidth - 10), x + labelWidth, ry + 16, "body", "foreground");
  });
  const height = content.rows.length * rowHeight;
  vline(ctx, x + labelWidth - 10, top, top + height, "border");
  roundedBox(ctx, x, top, width, height, { stroke: "border" });
  doc.y = top + height;
}

/**
 * Pictures in a grid, each in a cell with rounded corners and a thin edge. Every cell has the proportions of
 * the first picture, so the pictures of one set fill their cells exactly; a picture of other proportions is
 * drawn whole, centred in its cell. A picture that did not load leaves no cell, and nothing is drawn when
 * there is no picture at all.
 */
export function PictureGrid(doc: Doc, content: { pictures: (LogoImage | null)[]; columns?: number; space?: number }) {
  const { ctx, x, width } = doc;
  const pictures = content.pictures.filter((picture): picture is LogoImage => picture !== null);
  if (pictures.length === 0) return;
  const columns = content.columns ?? 2;
  const space = content.space ?? PDF_PAGE.blockGap;
  const cellWidth = (width - space * (columns - 1)) / columns;
  const cellHeight = cellWidth * (pictures[0].height / pictures[0].width);
  const top = doc.y;
  pictures.forEach((picture, index) => {
    const cx = x + (index % columns) * (cellWidth + space);
    const cy = top + Math.floor(index / columns) * (cellHeight + space);
    const scale = Math.min(cellWidth / picture.width, cellHeight / picture.height);
    const w = picture.width * scale;
    const h = picture.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx, cy, cellWidth, cellHeight, PDF_CORNERS["corner-xs"]);
    ctx.clip();
    ctx.fillStyle = PDF_COLORS.muted;
    ctx.fillRect(cx, cy, cellWidth, cellHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(picture.image, cx + (cellWidth - w) / 2, cy + (cellHeight - h) / 2, w, h);
    ctx.restore();
    roundedBox(ctx, cx, cy, cellWidth, cellHeight, { stroke: "border" });
  });
  const rows = Math.ceil(pictures.length / columns);
  doc.y = top + rows * cellHeight + (rows - 1) * space;
}

/**
 * A line that leads to a QR: its words on the left, wrapped in a narrow column, a rule in the `sun` colour
 * from the end of the last line to the QR, and the QR on the right, on a white square with a white margin.
 * The QR keeps its own proportions. Nothing is drawn without the QR. With `href`, the whole line, from its
 * words to the QR, is a link to that address: a reader on a phone cannot scan a QR on the same screen.
 */
export function ScanLine(
  doc: Doc,
  content: { text: string; qr: LogoImage | null; href?: string; qrSize?: number; textWidth?: number }
) {
  if (!content.qr) return;
  const { ctx, x, width } = doc;
  const top = doc.y;
  const qrSize = content.qrSize ?? 104;
  const margin = 6;
  const square = qrSize + 2 * margin;
  const sx = x + width - square;
  roundedBox(ctx, sx, top, square, square, { fill: "card", stroke: "border" });
  const scale = Math.min(qrSize / content.qr.width, qrSize / content.qr.height);
  const w = content.qr.width * scale;
  const h = content.qr.height * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(content.qr.image, sx + margin + (qrSize - w) / 2, top + margin + (qrSize - h) / 2, w, h);

  const lineHeight = 15;
  const lines = wrapText(ctx, content.text, "heading", content.textWidth ?? 240);
  const firstBaseline = top + square / 2 - ((lines.length - 1) * lineHeight) / 2 + 4;
  lines.forEach((line, n) => drawText(ctx, line, x, firstBaseline + n * lineHeight, "heading", "foreground"));
  const lastBaseline = firstBaseline + (lines.length - 1) * lineHeight;
  const ruleStart = x + measure(ctx, lines[lines.length - 1] ?? "", "heading") + 10;
  if (sx - 10 > ruleStart) hline(ctx, ruleStart, sx - 10, lastBaseline - 3.5, "sun", 2);
  if (content.href) doc.links.push({ x, y: top, width, height: square, url: content.href });
  doc.y = top + square;
}
