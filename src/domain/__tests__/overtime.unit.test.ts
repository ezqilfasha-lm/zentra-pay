import { describe, it, expect } from "vitest";
import { computeOvertimePay, sumDailyOvertimeHours } from "@/domain/overtime";

describe("computeOvertimePay", () => {
  it("returns 0 when there are no overtime hours", () => {
    expect(computeOvertimePay(4400, 0, 8, 1.5)).toBe(0);
    expect(computeOvertimePay(4400, -5, 8, 1.5)).toBe(0);
  });

  it("computes pay from the derived hourly rate × hours × multiplier", () => {
    // hourly = 5200 / (8*26) = 25.00; 10h × 25 × 1.5 = 375.00
    expect(computeOvertimePay(5200, 10, 8, 1.5)).toBe(375);
  });

  it("rounds to two decimals", () => {
    // hourly = 3000/208 = 14.4230...; 3h × 14.4230 × 2 = 86.538 -> 86.54
    expect(computeOvertimePay(3000, 3, 8, 2)).toBe(86.54);
  });

  it("respects a custom daily threshold", () => {
    // hourly = 4000 / (10*26) = 15.3846...; 5h × 15.3846 × 1.5 = 115.384 -> 115.38
    expect(computeOvertimePay(4000, 5, 10, 1.5)).toBe(115.38);
  });

  it("returns 0 for a degenerate (zero) threshold instead of dividing by zero", () => {
    expect(computeOvertimePay(4000, 5, 0, 1.5)).toBe(0);
  });
});

describe("sumDailyOvertimeHours", () => {
  const session = (employeeId: string, clockIn: string, hours: number) => ({ employeeId, clockIn, hours });

  it("adds the sessions before and after a break into one day", () => {
    const hours = sumDailyOvertimeHours(
      [session("a", "2026-11-02T08:30:00", 4.5), session("a", "2026-11-02T14:15:00", 7.75)],
      8,
    );
    expect(hours.get("a")).toBe(4.25);
  });

  it("does not let a short day cancel overtime from a long one", () => {
    const hours = sumDailyOvertimeHours(
      [session("a", "2026-11-02T08:30:00", 10), session("a", "2026-11-03T08:30:00", 4)],
      8,
    );
    expect(hours.get("a")).toBe(2);
  });

  it("keeps employees separate", () => {
    const hours = sumDailyOvertimeHours(
      [session("a", "2026-11-02T08:30:00", 6), session("b", "2026-11-02T08:30:00", 9)],
      8,
    );
    expect(hours.get("a")).toBe(0);
    expect(hours.get("b")).toBe(1);
  });
});
