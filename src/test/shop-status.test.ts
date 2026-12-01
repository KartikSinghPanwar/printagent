import { describe, expect, it } from "vitest";

import { isAgentOnline } from "@/lib/shop-status";

describe("shop agent status", () => {
  it("shows online only when the last heartbeat is within the last 30 seconds", () => {
    const now = Date.parse("2026-11-30T16:00:30.000Z");
    expect(isAgentOnline("2026-11-30T16:00:00.000Z", now)).toBe(true);
    expect(isAgentOnline("2026-11-30T15:59:59.000Z", now)).toBe(false);
    expect(isAgentOnline("2026-11-30T16:00:31.000Z", now)).toBe(false);
    expect(isAgentOnline(null, now)).toBe(false);
  });
});