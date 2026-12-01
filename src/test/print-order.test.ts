import { describe, expect, it } from "vitest";

import {
  A4_PAGE_HEIGHT,
  A4_PAGE_WIDTH,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  SESSION_SECONDS,
  calculatePrintPrice,
  getUploadLimitError,
  getRemainingSeconds,
  makePrintJobFileName,
  mergePrintFiles,
  parsePageRange,
  validateUploadFile,
} from "@/lib/print-order";
import { PDFDocument } from "pdf-lib";

describe("print order rules", () => {
  it("allows up to 10 files and 25 MB combined", () => {
    expect(MAX_UPLOAD_FILES).toBe(10);
    expect(MAX_UPLOAD_BYTES).toBe(25 * 1024 * 1024);
    expect(getUploadLimitError(9, MAX_UPLOAD_BYTES - 1024, 1024)).toBeNull();
    expect(getUploadLimitError(9, MAX_UPLOAD_BYTES - 1024, 1025)).toContain("25 MB combined limit");
    expect(getUploadLimitError(10, 0, 0)).toContain("up to 10 files");
    expect(() =>
      validateUploadFile({ name: "ready.pdf", size: MAX_UPLOAD_BYTES, type: "application/pdf" }),
    ).not.toThrow();
    expect(() =>
      validateUploadFile({ name: "notes.docx", size: 12, type: "application/octet-stream" }),
    ).toThrow("Choose a PDF, JPG, JPEG, or PNG file.");
  });

  it("uses the requested A4 page size for uploaded images", () => {
    expect(A4_PAGE_WIDTH).toBe(595);
    expect(A4_PAGE_HEIGHT).toBe(842);
  });

  it("merges PDFs in file order and gives multi-file orders the requested name", async () => {
    const first = await PDFDocument.create();
    first.addPage([210, 297]);
    const second = await PDFDocument.create();
    second.addPage([595, 842]);

    const merged = await mergePrintFiles([
      { fileName: "notes.pdf", pdfBytes: await first.save(), totalPages: 1 },
      { fileName: "id_front.jpg", pdfBytes: await second.save(), totalPages: 1 },
    ]);
    const opened = await PDFDocument.load(merged.pdfBytes);

    expect(merged.fileName).toBe("notes.pdf + 1 more.pdf");
    expect(merged.totalPages).toBe(2);
    expect(opened.getPageCount()).toBe(2);
    expect(opened.getPage(0).getWidth()).toBe(210);
    expect(opened.getPage(1).getWidth()).toBe(595);
    expect(makePrintJobFileName([{ fileName: "only.pdf" }])).toBe("only.pdf");
  });

  it("starts each session with a 15-minute countdown", () => {
    expect(SESSION_SECONDS).toBe(15 * 60);
    expect(getRemainingSeconds(900_000, 0)).toBe(900);
    expect(getRemainingSeconds(500, 1_000)).toBe(0);
  });

  it("counts each requested page once and rejects ranges outside the uploaded PDF", () => {
    expect(parsePageRange("1-3, 5", 5)).toEqual([1, 2, 3, 5]);
    expect(() => parsePageRange("1-6", 5)).toThrow("from 1 to 5");
  });

  it("uses the B&W duplex rate only for double-sided B&W orders", () => {
    const shop = { bw_price: 2, color_price: 8, duplex_price: 3 };
    expect(calculatePrintPrice(4, 2, false, true, shop)).toBe(24);
    expect(calculatePrintPrice(4, 2, true, true, shop)).toBe(64);
  });
});
