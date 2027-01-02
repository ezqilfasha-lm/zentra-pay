import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ContributionSummary } from "@/components/ContributionSummary";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("ContributionSummary", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 15));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    [{ icNumber: "900101-10-1234" }, "employee 11%, employer 13% (12% above RM5,000). Group: under 60. SOCSO: employee and employer. EIS: employee and employer."],
    [{ icNumber: "650310-10-1234" }, "employee 0%, employer 4%. Group: citizen aged 60 or over. SOCSO: employer only. EIS: not charged."],
    [{ icNumber: "650310-10-1234", isPermanentResident: true }, "employee 5.5%, employer 6.5% (6% above RM5,000). Group: permanent resident aged 60 or over. SOCSO: employer only."],
    [{ icNumber: "A1234567", isForeignWorker: true, dateOfBirth: "1990-01-01" }, "employee 2%, employer 2%. Group: foreign worker. SOCSO: employee and employer. EIS: not charged."],
    [{ icNumber: "A1234567", isForeignWorker: true, dateOfBirth: "1965-03-10" }, "Group: foreign worker. SOCSO: employer only. EIS: not charged."],
    [{ icNumber: "A1234567", isForeignWorker: true }, "Enter the date of birth so the age can be checked."],
    [{ icNumber: "6503" }, "Enter a full IC number so the age can be checked."],
  ])("describes %j", (employee, text) => {
    render(<ContributionSummary employee={employee} />);
    const summary = screen.getByRole("status");
    const shown = [...summary.querySelectorAll("p")].map((line) => line.textContent).join(" ");
    expect(shown).toContain(text);
  });
});
