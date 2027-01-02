import { deductionLines, earningLines, employerLines, totalEmployerCost } from "@/domain/payslipLines";
import { employeeDetails, formatAmount, Lines, PAGE_STYLE, Row, type PayslipTemplateProps } from "./shared";

export function SimplePayslip({ payslip, period, companyName, companyRegistration, companyAddress, design }: PayslipTemplateProps) {
  const lineStyle = { borderBottom: "1px solid #d4d4d4", padding: "9px 0" };
  const totalStyle = { padding: "10px 0", fontWeight: 700 };
  const heading = (title: string) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, margin: "30px 0 6px" }}>
      <span style={{ fontWeight: 700 }}>{title}</span>
      <span style={{ color: "#444" }}>RM</span>
    </div>
  );

  return (
    <div style={{ ...PAGE_STYLE, padding: "64px 72px", color: "#000", fontSize: 13 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 24 }}>
        <div>
          {design.logo && <div style={{ marginBottom: 10 }}><img src={design.logo} alt="" style={{ maxWidth: 160, maxHeight: 56, width: "auto", height: "auto" }} /></div>}
          <div style={{ fontSize: 21, fontWeight: 700 }}>{companyName}</div>
          <div style={{ marginTop: 5, lineHeight: 1.6, color: "#333", fontSize: 12 }}>{companyRegistration}</div>
          <div style={{ lineHeight: 1.6, color: "#333", fontSize: 12, maxWidth: 360 }}>{companyAddress}</div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontSize: 21, fontWeight: 700 }}>Payslip</div>
          <div style={{ marginTop: 5, color: "#333", fontSize: 12 }}>{period}</div>
        </div>
      </div>

      <div style={{ borderTop: "2px solid #000", borderBottom: "2px solid #000", marginTop: 26, padding: "14px 0", display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 48, rowGap: 9 }}>
        {employeeDetails(payslip).map(([label, value]) => (
          <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ color: "#444", whiteSpace: "nowrap" }}>{label}</span>
            <span style={{ fontWeight: 600, textAlign: "right" }}>{value}</span>
          </div>
        ))}
      </div>

      {heading("Earnings")}
      <Lines lines={earningLines(payslip)} style={lineStyle} />
      <Row label="Gross pay" value={formatAmount(payslip.grossPay)} style={totalStyle} />

      {heading("Deductions")}
      <Lines lines={deductionLines(payslip)} style={lineStyle} />
      <Row label="Total deductions" value={formatAmount(payslip.totalDeductions)} style={totalStyle} />

      <Row label="Net pay" value={`RM ${formatAmount(payslip.netPay)}`} style={{ marginTop: 24, borderTop: "2px solid #000", borderBottom: "2px solid #000", padding: "15px 0", fontSize: 20, fontWeight: 700 }} />

      <div style={{ width: 330, marginTop: 30 }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Paid by your employer</div>
        <div style={{ color: "#444", fontSize: 12, marginBottom: 6 }}>Not deducted from your salary</div>
        <Lines lines={employerLines(payslip)} style={{ padding: "5px 0" }} />
        {design.showEmployerCost && (
          <>
            <Row label="Gross pay" value={formatAmount(payslip.grossPay)} style={{ padding: "5px 0 9px" }} />
            <Row label="Total employer cost" value={formatAmount(totalEmployerCost(payslip))} style={{ borderTop: "1px solid #000", padding: "9px 0", fontWeight: 700 }} />
          </>
        )}
      </div>

      <div style={{ marginTop: 30, fontSize: 10.5, lineHeight: 1.6, color: "#444" }}>
        This is a computer-generated payslip. No signature is required. Ref: {payslip.id}
      </div>
    </div>
  );
}
