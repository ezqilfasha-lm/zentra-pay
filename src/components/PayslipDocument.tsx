import { useEffect, useState } from "react";
import type { Payslip } from "@/domain/types";
import QRCode from "qrcode";

interface PayslipDocumentProps {
  payslip: Payslip;
  month: number;
  year: number;
  shareUrl?: string;
  companyName?: string;
  companyRegistration?: string;
  companyAddress?: string;
}

const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function PayslipDocument({ payslip, month, year, shareUrl, companyName = "", companyRegistration = "", companyAddress = "" }: PayslipDocumentProps) {
  const [qrUrl, setQrUrl] = useState("");
  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;
  const emp = payslip.employee;
  // Keep the original name if available (live or snapshot); avoid replacing it with "Former employee".
  const name = emp?.name ?? payslip.employeeNameSnapshot ?? "";
  const ic = emp?.icNumber ?? payslip.employeeIcNumberSnapshot ?? "";
  // If employee is soft-deleted, or only snapshot exists, show position as "Former employee"
  const hasLiveEmployee = !!emp;
  const isDeleted = !!emp?.deleted;
  const position = (isDeleted || (!hasLiveEmployee && (payslip.employeeNameSnapshot || payslip.employeePositionSnapshot)))
    ? "Former employee"
    : (emp?.position ?? payslip.employeePositionSnapshot ?? "");
  const epf = emp?.epfNumber ?? payslip.employeeEpfNumberSnapshot ?? "";
  const socso = emp?.socsoNumber ?? payslip.employeeSocsoNumberSnapshot ?? "";

  useEffect(() => {
    // If a share URL is provided, QR encodes that URL for direct PDF download
    // Otherwise, fall back to encoding payslip summary text
    const qrContent = shareUrl || [
      `PAYSLIP — ${monthNames[month]} ${year}`,
      `Ref: ${payslip.id}`,
      ``,
      `Company: ${companyName}`,
      `Reg: ${companyRegistration}`,
      ``,
      `Employee: ${name}`,
      `IC: ${ic}`,
      `Position: ${position}`,
      `EPF No: ${epf}`,
      ``,
      `--- EARNINGS ---`,
      `Basic Salary: RM ${payslip.earnings.basicSalary.toFixed(2)}`,
      payslip.earnings.allowances > 0 ? `Allowances: RM ${payslip.earnings.allowances.toFixed(2)}` : '',
      payslip.earnings.overtime > 0 ? `Overtime: RM ${payslip.earnings.overtime.toFixed(2)}` : '',
      payslip.earnings.bonus > 0 ? `Bonus: RM ${payslip.earnings.bonus.toFixed(2)}` : '',
      payslip.earnings.commissions > 0 ? `Commissions: RM ${payslip.earnings.commissions.toFixed(2)}` : '',
      `Gross Pay: RM ${payslip.grossPay.toFixed(2)}`,
      ``,
      `--- DEDUCTIONS ---`,
      `EPF (11%): RM ${payslip.deductions.epfEmployee.toFixed(2)}`,
      `SOCSO: RM ${payslip.deductions.socsoEmployee.toFixed(2)}`,
      `EIS (0.2%): RM ${payslip.deductions.eisEmployee.toFixed(2)}`,
      payslip.deductions.pcb > 0 ? `PCB/Tax: RM ${payslip.deductions.pcb.toFixed(2)}` : '',
      `Total Deductions: RM ${payslip.totalDeductions.toFixed(2)}`,
      ``,
      `NET PAY: RM ${payslip.netPay.toFixed(2)}`,
    ].filter(Boolean).join('\n');

    QRCode.toDataURL(qrContent, { width: 200, margin: 1, errorCorrectionLevel: shareUrl ? "M" : "L" }).then(setQrUrl).catch(() => {
      const compact = [
        `${name} | ${monthNames[month]} ${year}`,
        `Net: RM ${payslip.netPay.toFixed(2)}`,
      ].join('\n');
      QRCode.toDataURL(compact, { width: 200, margin: 1 }).then(setQrUrl);
    });
  }, [payslip, month, year, companyName, companyRegistration, name, ic, position, epf, shareUrl]);

  return (
    <div style={{ width: 794, padding: 40, backgroundColor: "#ffffff", fontFamily: "Inter, system-ui, sans-serif", color: "#1a1a2e" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32, borderBottom: "3px solid #1a3a6b", paddingBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1a3a6b", margin: 0 }}>{companyName}</h1>
          <p style={{ fontSize: 11, color: "#666", margin: "4px 0 0" }}>{companyRegistration}</p>
          <p style={{ fontSize: 11, color: "#666", margin: "2px 0 0", maxWidth: 350 }}>{companyAddress}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: "#1a3a6b", margin: 0, textTransform: "uppercase", letterSpacing: 2 }}>Payslip</h2>
          <p style={{ fontSize: 13, color: "#333", margin: "4px 0 0", fontWeight: 500 }}>{monthNames[month]} {year}</p>
          <p style={{ fontSize: 10, color: "#999", margin: "2px 0 0" }}>Ref: {payslip.id}</p>
        </div>
      </div>

      {/* Employee Info */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 28, padding: 16, backgroundColor: "#f8f9fb", borderRadius: 8 }}>
        <div>
          <p style={{ fontSize: 10, color: "#888", margin: 0, textTransform: "uppercase", letterSpacing: 1 }}>Employee Name</p>
          <p style={{ fontSize: 14, fontWeight: 600, margin: "2px 0 0" }}>{name}</p>
        </div>
        <div>
          <p style={{ fontSize: 10, color: "#888", margin: 0, textTransform: "uppercase", letterSpacing: 1 }}>IC Number</p>
          <p style={{ fontSize: 13, fontWeight: 500, margin: "2px 0 0", fontFamily: "JetBrains Mono, monospace" }}>{ic}</p>
        </div>
        <div>
          <p style={{ fontSize: 10, color: "#888", margin: 0, textTransform: "uppercase", letterSpacing: 1 }}>Position</p>
          <p style={{ fontSize: 13, margin: "2px 0 0" }}>{position}</p>
        </div>
        <div>
          <p style={{ fontSize: 10, color: "#888", margin: 0, textTransform: "uppercase", letterSpacing: 1 }}>EPF No.</p>
          <p style={{ fontSize: 13, fontFamily: "JetBrains Mono, monospace", margin: "2px 0 0" }}>{epf}</p>
        </div>
        <div>
          <p style={{ fontSize: 10, color: "#888", margin: 0, textTransform: "uppercase", letterSpacing: 1 }}>SOCSO No.</p>
          <p style={{ fontSize: 13, fontFamily: "JetBrains Mono, monospace", margin: "2px 0 0" }}>{socso}</p>
        </div>
      </div>

      {/* Tables */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 24 }}>
        {/* Earnings */}
        <div>
          <h3 style={{ fontSize: 11, fontWeight: 600, color: "#1a3a6b", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>Earnings</h3>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <tbody>
              {[
                ["Basic Salary", payslip.earnings.basicSalary],
                ["Allowances", payslip.earnings.allowances],
                ["Overtime", payslip.earnings.overtime],
                ["Bonus", payslip.earnings.bonus],
                ["Commissions", payslip.earnings.commissions],
                ...(payslip.earnings.customEarnings || []).map((ce) => [ce.name, ce.amount]),
              ].filter(([, v]) => (v as number) > 0).map(([label, val]) => (
                <tr key={label as string} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "6px 0", color: "#555" }}>{label as string}</td>
                  <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "JetBrains Mono, monospace", fontWeight: 500 }}>{fmt(val as number)}</td>
                </tr>
              ))}
              <tr style={{ borderTop: "2px solid #1a3a6b" }}>
                <td style={{ padding: "8px 0", fontWeight: 700, color: "#1a3a6b" }}>Gross Pay</td>
                <td style={{ padding: "8px 0", textAlign: "right", fontFamily: "JetBrains Mono, monospace", fontWeight: 700, color: "#1a3a6b" }}>{fmt(payslip.grossPay)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Deductions */}
        <div>
          <h3 style={{ fontSize: 11, fontWeight: 600, color: "#c0392b", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>Employee Deductions</h3>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <tbody>
              {[
                ["EPF (11%)", payslip.deductions.epfEmployee],
                ["SOCSO", payslip.deductions.socsoEmployee],
                ["EIS (0.2%)", payslip.deductions.eisEmployee],
                ["PCB / Tax", payslip.deductions.pcb],
                ...(payslip.deductions.customDeductions || []).map((cd) => [cd.name, cd.amount]),
              ].filter(([, v]) => (v as number) > 0).map(([label, val]) => (
                <tr key={label as string} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "6px 0", color: "#555" }}>{label as string}</td>
                  <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "JetBrains Mono, monospace", fontWeight: 500, color: "#c0392b" }}>{fmt(val as number)}</td>
                </tr>
              ))}
              <tr style={{ borderTop: "2px solid #c0392b" }}>
                <td style={{ padding: "8px 0", fontWeight: 700, color: "#c0392b" }}>Total Deductions</td>
                <td style={{ padding: "8px 0", textAlign: "right", fontFamily: "JetBrains Mono, monospace", fontWeight: 700, color: "#c0392b" }}>{fmt(payslip.totalDeductions)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Employer Contributions */}
      <div style={{ marginBottom: 24 }}>
        <h3 style={{ fontSize: 11, fontWeight: 600, color: "#888", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>Employer Contributions (Not deducted from salary)</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          {[
            ["EPF Employer", payslip.employerContributions.epfEmployer],
            ["SOCSO Employer", payslip.employerContributions.socsoEmployer],
            ["EIS Employer", payslip.employerContributions.eisEmployer],
          ].map(([label, val]) => (
            <div key={label as string} style={{ padding: 12, backgroundColor: "#f8f9fb", borderRadius: 6, textAlign: "center" }}>
              <p style={{ fontSize: 10, color: "#888", margin: 0 }}>{label as string}</p>
              <p style={{ fontSize: 14, fontWeight: 600, fontFamily: "JetBrains Mono, monospace", margin: "4px 0 0" }}>{fmt(val as number)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Net Pay Box */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 20, backgroundColor: "#1a3a6b", borderRadius: 10, marginBottom: 16 }}>
        <div>
          <p style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", margin: 0, textTransform: "uppercase", letterSpacing: 2 }}>Net Salary Payable</p>
          <p style={{ fontSize: 28, fontWeight: 800, color: "#fff", margin: "4px 0 0", fontFamily: "JetBrains Mono, monospace" }}>{fmt(payslip.netPay)}</p>
        </div>
        {qrUrl && <img src={qrUrl} alt="QR" style={{ width: 100, height: 100, borderRadius: 6 }} />}
      </div>

      {/* Total Employer Cost */}
      {(() => {
        const totalEmployerCost = payslip.grossPay + payslip.employerContributions.epfEmployer + payslip.employerContributions.socsoEmployer + payslip.employerContributions.eisEmployer;
        return (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 16, backgroundColor: "#f0f4f8", borderRadius: 8, border: "1px solid #d0d9e6", marginBottom: 24 }}>
            <div>
              <p style={{ fontSize: 10, color: "#666", margin: 0, textTransform: "uppercase", letterSpacing: 1.5 }}>Total Employer Cost for This Employee</p>
              <p style={{ fontSize: 10, color: "#999", margin: "2px 0 0" }}>Gross Pay + EPF Employer + SOCSO Employer + EIS Employer</p>
            </div>
            <p style={{ fontSize: 20, fontWeight: 700, color: "#1a3a6b", margin: 0, fontFamily: "JetBrains Mono, monospace" }}>{fmt(totalEmployerCost)}</p>
          </div>
        );
      })()}

      {/* Footer */}
      <div style={{ borderTop: "1px solid #eee", paddingTop: 12 }}>
        <p style={{ fontSize: 9, color: "#aaa", margin: 0, textAlign: "center" }}>
          This is a computer-generated payslip and does not require a signature. For queries, contact HR at {companyName}.
          Generated on {new Date().toLocaleDateString("en-MY")}. Scan QR code to view payslip data.
        </p>
      </div>
    </div>
  );
}
