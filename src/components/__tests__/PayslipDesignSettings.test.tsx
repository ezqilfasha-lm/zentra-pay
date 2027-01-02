import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PayslipDesignSettings } from "@/components/PayslipDesignSettings";
import { defaultPayslipDesign } from "@/domain/payslipDesign";

const store = vi.hoisted(() => ({ updatePayslipDesign: vi.fn() }));
vi.mock("@/stores/payrollStore", async () => {
  const { defaultPayslipDesign: payslipDesign } = await import("@/domain/payslipDesign");
  return {
    usePayrollStore: () => ({ payslipDesign, companyName: "Demo Clinic", companyRegistration: "", companyAddress: "", ...store }),
  };
});

describe("PayslipDesignSettings", () => {
  beforeEach(() => store.updatePayslipDesign.mockReset().mockResolvedValue(true));

  it("saves the chosen template, colour and employer cost choice", async () => {
    render(<PayslipDesignSettings companyId="comp-1" />);
    expect(screen.getByRole("radio", { name: "Classic" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "Branded" }));
    fireEvent.change(screen.getByLabelText("Company colour"), { target: { value: "#b78530" } });
    fireEvent.click(screen.getByRole("switch", { name: "Show total employer cost" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Payslip Design" }));

    await waitFor(() =>
      expect(store.updatePayslipDesign).toHaveBeenCalledWith(
        { ...defaultPayslipDesign, template: "branded", accentColor: "#b78530", showEmployerCost: true },
        "comp-1",
      ),
    );
  });

  it("refuses a logo that is not a picture", async () => {
    render(<PayslipDesignSettings companyId="comp-1" />);
    fireEvent.change(screen.getByLabelText("Logo file"), { target: { files: [new File(["x"], "logo.svg", { type: "image/svg+xml" })] } });
    await Promise.resolve();
    expect(screen.queryByAltText("Company logo")).not.toBeInTheDocument();
  });
});
