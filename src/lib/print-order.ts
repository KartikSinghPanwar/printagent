import { PDFDocument } from "pdf-lib";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_FILES = 10;
export const SESSION_SECONDS = 15 * 60;
export const SESSION_MILLISECONDS = SESSION_SECONDS * 1000;
export const A4_PAGE_WIDTH = 595;
export const A4_PAGE_HEIGHT = 842;
const MAX_IMAGE_WIDTH = 1600;
const JPEG_QUALITY = 0.8;

export interface ShopPricing {
  bw_price: number;
  color_price: number;
  duplex_price: number;
}

export interface PreparedPrintFile {
  pdfBytes: Uint8Array;
  totalPages: number;
  fileName: string;
}

export function validateUploadFile(file: Pick<File, "name" | "size" | "type">): void {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const supportedMimeType = ["application/pdf", "image/jpeg", "image/png"].includes(file.type);
  const supportedExtension = ["pdf", "jpg", "jpeg", "png"].includes(extension ?? "");

  if (!supportedMimeType && !supportedExtension) {
    throw new Error("Choose a PDF, JPG, JPEG, or PNG file.");
  }
}

export function getUploadLimitError(
  currentFileCount: number,
  currentBytes: number,
  nextFileBytes: number,
): string | null {
  if (currentFileCount >= MAX_UPLOAD_FILES) {
    return "You can add up to 10 files per order.";
  }
  if (currentBytes + nextFileBytes > MAX_UPLOAD_BYTES) {
    return "Adding this file would exceed the 25 MB combined limit.";
  }
  return null;
}

export function parsePageRange(input: string, totalPages: number): number[] {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new Error("The uploaded file has no printable pages.");
  }

  const pages = new Set<number>();
  const ranges = input.split(",");

  if (ranges.length === 0 || ranges.some((part) => part.trim() === "")) {
    throw new Error("Enter pages like 1-3, 5.");
  }

  for (const range of ranges) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(range.trim());
    if (!match) throw new Error("Enter pages like 1-3, 5.");

    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;

    if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
      throw new Error(`Choose page numbers from 1 to ${totalPages}.`);
    }
    if (start > end) throw new Error("Page ranges must go from a lower page to a higher page.");

    for (let page = start; page <= end; page += 1) pages.add(page);
  }

  return [...pages].sort((left, right) => left - right);
}

export function calculatePrintPrice(
  printablePages: number,
  copies: number,
  isColor: boolean,
  isDuplex: boolean,
  shop: ShopPricing,
): number {
  const rate =
    !isColor && isDuplex ? shop.duplex_price : isColor ? shop.color_price : shop.bw_price;
  return Math.round(printablePages * copies * rate * 100) / 100;
}

export function getRemainingSeconds(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

export function makeSafePdfFileName(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  const safeStem = stem
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return `${safeStem || "print-file"}.pdf`;
}

export function makePrintJobFileName(
  files: readonly Pick<PreparedPrintFile, "fileName">[],
): string {
  const firstFile = files[0];
  if (!firstFile) return "print-file.pdf";
  if (files.length === 1) return firstFile.fileName;
  return `${firstFile.fileName} + ${files.length - 1} more.pdf`;
}

export async function preparePrintFile(file: File): Promise<PreparedPrintFile> {
  validateUploadFile(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = file.name.split(".").pop()?.toLowerCase();
  const isPdf = file.type === "application/pdf" || extension === "pdf";

  if (isPdf) {
    try {
      const document = await PDFDocument.load(bytes);
      const totalPages = document.getPageCount();
      if (totalPages < 1) throw new Error("The uploaded file has no printable pages.");
      return { pdfBytes: await document.save(), totalPages, fileName: file.name };
    } catch (error) {
      if (error instanceof Error && /encrypt|password|decrypt/i.test(error.message)) {
        throw new Error("This PDF is password-protected or encrypted. Upload an unlocked PDF.");
      }
      if (error instanceof Error && error.message === "The uploaded file has no printable pages.") {
        throw error;
      }
      throw new Error("This PDF could not be opened. Check the file and try again.");
    }
  }

  try {
    const compressedJpeg = await resizeImageToJpeg(file);
    const document = await PDFDocument.create();
    const image = await document.embedJpg(compressedJpeg);
    const page = document.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT]);
    const scale = Math.min(A4_PAGE_WIDTH / image.width, A4_PAGE_HEIGHT / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    page.drawImage(image, {
      x: (A4_PAGE_WIDTH - width) / 2,
      y: (A4_PAGE_HEIGHT - height) / 2,
      width,
      height,
    });
    return {
      pdfBytes: await document.save(),
      totalPages: 1,
      fileName: file.name,
    };
  } catch {
    throw new Error("This image could not be prepared for printing. Choose a valid JPG or PNG.");
  }
}

export async function mergePrintFiles(
  files: readonly PreparedPrintFile[],
): Promise<PreparedPrintFile> {
  if (files.length === 0) throw new Error("Choose at least one file to print.");

  const mergedDocument = await PDFDocument.create();
  for (const file of files) {
    const sourceDocument = await PDFDocument.load(file.pdfBytes);
    const copiedPages = await mergedDocument.copyPages(
      sourceDocument,
      sourceDocument.getPageIndices(),
    );
    for (const page of copiedPages) mergedDocument.addPage(page);
  }

  return {
    pdfBytes: await mergedDocument.save(),
    totalPages: mergedDocument.getPageCount(),
    fileName: makePrintJobFileName(files),
  };
}

async function resizeImageToJpeg(file: File): Promise<Uint8Array> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The image could not be decoded."));
      image.src = objectUrl;
    });

    if (image.naturalWidth < 1 || image.naturalHeight < 1) {
      throw new Error("The image has invalid dimensions.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.min(image.naturalWidth, MAX_IMAGE_WIDTH);
    canvas.height = Math.max(
      1,
      Math.round((image.naturalHeight * canvas.width) / image.naturalWidth),
    );
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not prepare this image.");

    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("The browser could not compress this image."));
        },
        "image/jpeg",
        JPEG_QUALITY,
      );
    });
    return new Uint8Array(await jpegBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
