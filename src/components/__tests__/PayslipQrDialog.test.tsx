import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PayslipQrDialog } from "@/components/PayslipQrDialog";

const toDataURL = vi.hoisted(() => vi.fn());
vi.mock("qrcode", () => ({ default: { toDataURL } }));

const dialog = (url?: string) => (
  <PayslipQrDialog open onOpenChange={() => {}} url={url} employeeName="Raj Kumar a/l Subramaniam" period="November 2026" />
);

describe("PayslipQrDialog", () => {
  beforeEach(() => toDataURL.mockReset().mockImplementation(async (content: string) => `data:image/png;base64,${content}`));

  it("offers the QR code for download once the link is ready", async () => {
    const { rerender } = render(dialog());
    expect(screen.getByRole("button", { name: "Download QR" })).toBeDisabled();
    rerender(dialog("link-a"));
    const download = await screen.findByRole("link", { name: "Download QR" });
    expect(download).toHaveAttribute("href", "data:image/png;base64,link-a");
    expect(download).toHaveAttribute("download", "payslip-qr-Raj-Kumar-a-l-Subramaniam-November-2026.png");
  });

  it("never shows the previous payslip's QR code while the next one loads", async () => {
    const { rerender } = render(dialog("link-a"));
    await screen.findByRole("img");
    rerender(dialog());
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy QR" })).toBeDisabled();
  });
});
