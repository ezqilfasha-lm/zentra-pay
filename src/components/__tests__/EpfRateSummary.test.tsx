import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { EpfRateSummary } from "@/components/EpfRateSummary";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("EpfRateSummary", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 15));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    [{ icNumber: "900101-10-1234" }, "employee 11%, employer 13% (12% above RM5,000). Group: under 60."],
    [{ icNumber: "650310-10-1234" }, "employee 0%, employer 4%. Group: citizen aged 60 or over."],
    [{ icNumber: "650310-10-1234", isPermanentResident: true }, "employee 5.5%, employer 6.5% (6% above RM5,000). Group: permanent resident aged 60 or over."],
    [{ icNumber: "A1234567", isForeignWorker: true }, "employee 2%, employer 2%. Group: foreign worker."],
    [{ icNumber: "6503" }, "Enter a full IC number so the age can be checked."],
  ])("describes %j", (employee, text) => {
    render(<EpfRateSummary employee={employee} />);
    expect(screen.getByRole("status")).toHaveTextContent(text);
  });
});
