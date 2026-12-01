import { describe, expect, it } from "vitest";

import {
  MAX_UPLOAD_BYTES,
  SESSION_SECONDS,
  calculatePrintPrice,
  getRemainingSeconds,
  parsePageRange,
  validateUploadFile,
} from "@/lib/print-order";

describe("print order rules", () => {
  it("allows uploads up to 20 MB and rejects larger files", () => {
    expect(MAX_UPLOAD_BYTES).toBe(20 * 1024 * 1024);
    expect(() => validateUploadFile({ name: "ready.pdf", size: MAX_UPLOAD_BYTES, type: "application/pdf" })).not.toThrow();
    expect(() => validateUploadFile({ name: "large.pdf", size: MAX_UPLOAD_BYTES + 1, type: "application/pdf" })).toThrow("over 20 MB");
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