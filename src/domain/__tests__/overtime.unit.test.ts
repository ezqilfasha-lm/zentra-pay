import { describe, it, expect } from "vitest";
import { computeOvertimePay } from "@/domain/overtime";

describe("computeOvertimePay", () => {
  it("returns 0 when there are no overtime hours", () => {
    expect(computeOvertimePay(4400, 0, 8, 1.5)).toBe(0);
    expect(computeOvertimePay(4400, -5, 8, 1.5)).toBe(0);
  });

  it("computes pay from the derived hourly rate × hours × multiplier", () => {
    // hourly = 4400 / (8*22) = 4400/176 = 25.00; 10h × 25 × 1.5 = 375.00
    expect(computeOvertimePay(4400, 10, 8, 1.5)).toBe(375);
  });

  it("rounds to two decimals", () => {
    // hourly = 3000/176 = 17.0454...; 3h × 17.0454 × 2 = 102.2727 -> 102.27
    expect(computeOvertimePay(3000, 3, 8, 2)).toBe(102.27);
  });

  it("respects a custom daily threshold", () => {
    // hourly = 4000 / (10*22) = 18.1818...; 5h × 18.1818 × 1.5 = 136.3636 -> 136.36
    expect(computeOvertimePay(4000, 5, 10, 1.5)).toBe(136.36);
  });

  it("returns 0 for a degenerate (zero) threshold instead of dividing by zero", () => {
    expect(computeOvertimePay(4000, 5, 0, 1.5)).toBe(0);
  });
});
