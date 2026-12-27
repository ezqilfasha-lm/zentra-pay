import type { CSSProperties } from "react";
import type { Payslip } from "@/domain/types";
import type { PayslipDesign } from "@/domain/payslipDesign";
import type { PayslipLine, YearToDate } from "@/domain/payslipLines";
import { payslipEmployeePosition } from "@/domain/payslipEmployee";

export interface PayslipTemplateProps {
  payslip: Payslip;
  period: string;
  companyName: string;
  companyRegistration: string;
  companyAddress: string;
  design: PayslipDesign;
  yearToDate: YearToDate | null;
}

export const PAGE_STYLE: CSSProperties = {
  width: 794,
  backgroundColor: "#ffffff",
  fontFamily: "Inter, system-ui, sans-serif",
  lineHeight: 1.25,
};

export const formatAmount = (amount: number) =>
  amount.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function employeeDetails(payslip: Payslip): [string, string][] {
  const employee = payslip.employee;
  return [
    ["Name", employee?.name ?? ""],
    ["Position", payslipEmployeePosition(payslip)],
    ["IC number", employee?.icNumber ?? ""],
    ["EPF number", employee?.epfNumber ?? ""],
    ["SOCSO number", employee?.socsoNumber ?? ""],
    ["Tax number", employee?.taxNumber ?? ""],
  ];
}

export function Row({ label, value, style }: { label: string; value: string; style?: CSSProperties }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, ...style }}>
      <span>{label}</span>
      <span style={{ whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
}

export function Lines({ lines, style }: { lines: PayslipLine[]; style?: CSSProperties }) {
  return (
    <>
      {lines.map((line, index) => (
        <Row key={`${line.label}-${index}`} label={line.label} value={formatAmount(line.amount)} style={style} />
      ))}
    </>
  );
}

function initials(companyName: string) {
  return companyName.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("");
}

export function CompanyLogo({ logo, companyName, size, style }: { logo: string | null; companyName: string; size: number; style?: CSSProperties }) {
  if (logo) return <img src={logo} alt="" style={{ maxWidth: size * 2.5, maxHeight: size, width: "auto", height: "auto" }} />;
  return (
    <div style={{ width: size, height: size, flexShrink: 0, fontSize: size * 0.36, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", ...style }}>
      {initials(companyName)}
    </div>
  );
}
