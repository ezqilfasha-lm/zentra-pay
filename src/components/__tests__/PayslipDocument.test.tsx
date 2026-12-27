import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PayslipDocument } from "@/components/PayslipDocument";
import { generateDemoPayroll } from "@/domain/seedData";

const toDataURL = vi.hoisted(() => vi.fn());
vi.mock("qrcode", () => ({ default: { toDataURL } }));

const payslip = generateDemoPayroll().payslips[0];

describe("PayslipDocument", () => {
  beforeEach(() => toDataURL.mockReset().mockResolvedValue("data:image/png;base64,"));

  it("puts only the payslip reference in the QR code", async () => {
    render(<PayslipDocument payslip={payslip} month={11} year={2026} companyName="Demo Clinic" />);
    await screen.findByAltText("QR");
    expect(toDataURL.mock.calls.map(([content]) => content)).toEqual([`Payslip ref: ${payslip.id}`]);
    expect(screen.getByText(/QR code holds the payslip reference/)).toBeInTheDocument();
  });

  it("puts the download link in the QR code once the payslip is shared", async () => {
    render(<PayslipDocument payslip={payslip} month={11} year={2026} shareUrl="https://example.com/p" />);
    await screen.findByAltText("QR");
    expect(toDataURL.mock.calls.map(([content]) => content)).toEqual(["https://example.com/p"]);
    expect(screen.getByText(/Scan QR code to download this payslip/)).toBeInTheDocument();
  });

  it("shows the employee's tax number", async () => {
    render(<PayslipDocument payslip={payslip} month={11} year={2026} />);
    await screen.findByAltText("QR");
    expect(screen.getByText("Tax No.")).toBeInTheDocument();
    expect(screen.getByText("SG10234567080")).toBeInTheDocument();
  });
});
