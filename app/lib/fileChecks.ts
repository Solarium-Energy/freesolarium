/**
 * The checks of a file a visitor chooses, shared by the booking page and the light bill page.
 */

export const MAX_MB = 10;
export const MAX_VIDEO_MB = 50;

export const EXTENSION_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  gif: "image/gif",
  tif: "image/tiff",
  tiff: "image/tiff",
  bmp: "image/bmp",
  avif: "image/avif",
  pdf: "application/pdf",
  mp4: "video/mp4",
};

// Accepted on every photo input but deliberately left out of `accept`: with them listed,
// Safari converts ordinary JPG and PNG photos to HEIC. Without them, an iPhone converts
// HEIC photos to JPEG itself. A HEIC file that still arrives is uploaded as it is.
export const HEIC_TYPES = ["image/heic", "image/heif"];

// Four more picture types the CRM takes. Like HEIC they pass on every photo input and are left out of
// `accept`, so that what a phone hands over for a photo does not change.
export const OTHER_PHOTO_TYPES = ["image/gif", "image/tiff", "image/bmp", "image/avif"];

// image/jpeg stays first in every list: Safari converts photos to the first type listed.
export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

/** The file's type, or when the browser gives none, the type its extension implies. */
export function fileType(file: File) {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_TYPES[extension] ?? "";
}

/**
 * The checks of a chosen file, in this order: its type (HEIC, GIF, TIFF, BMP and AVIF pass on photo inputs),
 * then its size.
 * Returns the sentence that refuses the file, or null when it is taken.
 * With `namesHeic` false, a refused type does not suggest HEIC, for a page whose files are read by a
 * system that cannot read it. A HEIC file is still taken.
 */
export function checkFile(f: File, accept: string, isGu: boolean, namesHeic = true): string | null {
  const type = fileType(f);
  const allowed = accept.split(",");
  const takesPhotos = allowed.includes("image/jpeg");
  const extraPhoto = HEIC_TYPES.includes(type) || OTHER_PHOTO_TYPES.includes(type);
  if (!allowed.includes(type) && !(takesPhotos && extraPhoto)) {
    const takesPdf = allowed.includes("application/pdf");
    const takesVideo = allowed.includes("video/mp4");
    const ending = isGu
      ? takesPdf ? ", અથવા PDF" : takesVideo ? ", અથવા MP4 વીડિયો" : ""
      : takesPdf ? ", or a PDF" : takesVideo ? ", or an MP4 video" : "";
    const photos = isGu
      ? namesHeic ? "JPG, PNG, WebP અથવા HEIC ફોટો" : "JPG, PNG અથવા WebP ફોટો"
      : namesHeic ? "JPG, PNG, WebP or HEIC photo" : "JPG, PNG or WebP photo";
    return isGu
      ? `આ ફાઇલનો પ્રકાર માન્ય નથી. કૃપા કરીને ${photos}${ending} પસંદ કરો.`
      : `This file type is not allowed. Please choose a ${photos}${ending}.`;
  }
  const maxMb = type === "video/mp4" ? MAX_VIDEO_MB : MAX_MB;
  if (f.size > maxMb * 1024 * 1024) {
    return isGu
      ? `ફાઇલ ${maxMb} MB કરતા ઓછી હોવી જોઈએ.`
      : `File must be under ${maxMb} MB.`;
  }
  return null;
}
