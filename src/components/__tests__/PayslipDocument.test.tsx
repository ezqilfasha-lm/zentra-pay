import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PayslipDocument } from "@/components/PayslipDocument";
import { defaultPayslipDesign, PAYSLIP_TEMPLATES, type PayslipDesign } from "@/domain/payslipDesign";
import { generateDemoPayroll } from "@/domain/seedData";
import type { Employee } from "@/domain/types";

const demo = generateDemoPayroll().payslips[0];
const LOGO = "data:image/png;base64,AAAA";

function show(design: Partial<PayslipDesign> = {}, employee: Partial<Employee> = {}) {
  const payslip = { ...demo, employee: { ...demo.employee!, ...employee } };
  return render(
    <PayslipDocument payslip={payslip} month={3} year={2026} companyName="Demo Clinic" design={{ ...defaultPayslipDesign, ...design }} />,
  );
}

describe.each(PAYSLIP_TEMPLATES)("$name payslip", ({ id: template }) => {
  it("shows the same employee, totals and statutory lines", () => {
    const { container } = show({ template });
    for (const text of ["Demo Clinic", "March 2026", "Dr. Siti Aminah", "SG10234567080", "10,000.00", "1,100.00", demo.id]) {
      expect(container).toHaveTextContent(text);
    }
    const net = demo.netPay.toLocaleString("en-MY", { minimumFractionDigits: 2 });
    expect(container).toHaveTextContent(`RM ${net}`);
  });

  it("shows the total employer cost only when switched on", () => {
    const { unmount } = show({ template });
    expect(screen.queryByText("Total employer cost")).not.toBeInTheDocument();
    unmount();
    const { container } = show({ template, showEmployerCost: true });
    expect(screen.getByText("Total employer cost")).toBeInTheDocument();
    expect(container).toHaveTextContent("11,316.05");
  });

  it("shows the company logo", () => {
    const { container } = show({ template, logo: LOGO });
    expect(container.querySelector("img")).toHaveAttribute("src", LOGO);
  });
});

it.each(["classic", "branded"] as const)("%s adds up gross pay and contributions beside the total employer cost", (template) => {
  const { container, unmount } = show({ template });
  expect(container).not.toHaveTextContent("1,316.05");
  unmount();
  expect(show({ template, showEmployerCost: true }).container).toHaveTextContent("1,316.05");
});

it("simple lists gross pay above the total employer cost", () => {
  const { unmount } = show({ template: "simple" });
  expect(screen.getAllByText("Gross pay")).toHaveLength(1);
  unmount();
  show({ template: "simple", showEmployerCost: true });
  expect(screen.getAllByText("Gross pay")).toHaveLength(2);
});

describe("Classic payslip", () => {
  it("shows only the last four digits of the bank account", () => {
    const { container } = show({}, { bankName: "Maybank", bankAccount: "112233445566" });
    expect(screen.getByText("Paid to: Maybank account ending 5566")).toBeInTheDocument();
    expect(container).not.toHaveTextContent("112233445566");
  });

  it("leaves out details the employee does not have", () => {
    show({}, { employeeNo: "0002", department: "" });
    expect(screen.getByText("0002")).toBeInTheDocument();
    expect(screen.queryByText("Department")).not.toBeInTheDocument();
    expect(screen.queryByText(/Paid to/)).not.toBeInTheDocument();
  });
});

it.each(PAYSLIP_TEMPLATES)("$name keeps the job title of someone who has left", ({ id: template }) => {
  const { container } = show({ template }, { deleted: true, status: "TERMINATED" });
  expect(container).toHaveTextContent("General Practitioner");
});
