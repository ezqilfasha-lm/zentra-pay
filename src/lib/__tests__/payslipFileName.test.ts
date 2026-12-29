import { describe, expect, it } from "vitest";
import { payslipFileName } from "@/lib/payslipFileName";

describe("payslipFileName", () => {
  it.each([
    ["Lim Wei Ling", 12, "payslip-Lim-Wei-Ling-2026-12.pdf"],
    ["Lim Wei Ling", 1, "payslip-Lim-Wei-Ling-2026-01.pdf"],
    ["Raj Kumar a/l Subramaniam", 3, "payslip-Raj-Kumar-a-l-Subramaniam-2026-03.pdf"],
    [undefined, 3, "payslip-employee-2026-03.pdf"],
  ])("names the file of %s for month %i", (name, month, expected) => {
    expect(payslipFileName(name, { month, year: 2026 })).toBe(expected);
  });
});
