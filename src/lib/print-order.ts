import { PDFDocument } from "pdf-lib";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const SESSION_SECONDS = 15 * 60;
export const SESSION_MILLISECONDS = SESSION_SECONDS * 1000;
export const A4_PAGE_WIDTH = 595.28;
export const A4_PAGE_HEIGHT = 841.89;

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
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("This file is over 20 MB. Choose a smaller file to continue.");
  }

  const extension = file.name.split(".").pop()?.toLowerCase();
  const supportedMimeType = ["application/pdf", "image/jpeg", "image/png"].includes(file.type);
  const supportedExtension = ["pdf", "jpg", "jpeg", "png"].includes(extension ?? "");

  if (!supportedMimeType && !supportedExtension) {
    throw new Error("Choose a PDF, JPG, JPEG, or PNG file.");
  }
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
  const rate = !isColor && isDuplex ? shop.duplex_price : isColor ? shop.color_price : shop.bw_price;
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
      return { pdfBytes: bytes, totalPages, fileName: file.name };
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
    const document = await PDFDocument.create();
    const image = file.type === "image/png" || extension === "png"
      ? await document.embedPng(bytes)
      : await document.embedJpg(bytes);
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
      fileName: makeSafePdfFileName(file.name),
    };
  } catch {
    throw new Error("This image could not be prepared for printing. Choose a valid JPG or PNG.");
  }
}