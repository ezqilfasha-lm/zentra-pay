import { accentPalette } from "@/domain/payslipDesign";
import { deductionLines, earningLines, employerLines, totalEmployerContributions, totalEmployerCost } from "@/domain/payslipLines";
import { CompanyLogo, formatAmount, Lines, PAGE_STYLE, Row, type PayslipTemplateProps } from "./shared";

const COLUMNS = "1fr 1.12fr 1.12fr";

export function ClassicPayslip({ payslip, period, companyName, companyRegistration, companyAddress, design, yearToDate }: PayslipTemplateProps) {
  const { strong, tint } = accentPalette(design.accentColor);
  const border = `1px solid ${strong}`;
  const employee = payslip.employee;
  const accountEnding = employee?.bankAccount?.slice(-4);
  const details = [
    ["Employee name", employee?.name],
    ["Employee no.", employee?.employeeNo],
    ["Job title", employee?.position],
    ["Department", employee?.department],
    ["IC / passport no.", employee?.icNumber],
    ["Income tax no.", employee?.taxNumber],
    ["EPF no.", employee?.epfNumber],
    ["SOCSO no.", employee?.socsoNumber],
  ].filter(([, value]) => value);

  const heading = (title: string, divided = false) => (
    <Row label={title} value="RM" style={{ padding: "8px 10px", borderTop: divided ? border : undefined, borderBottom: border, backgroundColor: tint, color: strong, fontWeight: 700 }} />
  );
  const listStyle = { padding: "5px 0" };
  const totalStyle = { padding: 10, fontWeight: 700 };

  return (
    <div style={{ ...PAGE_STYLE, padding: "44px 40px", color: "#1c2230", fontSize: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <CompanyLogo logo={design.logo} companyName={companyName} size={60} style={{ border: `2px solid ${strong}`, borderRadius: 30, color: strong }} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, color: strong }}>{companyName}</div>
            <div style={{ fontSize: 11, lineHeight: 1.6, color: "#555", marginTop: 2 }}>{companyRegistration}</div>
            <div style={{ fontSize: 11, lineHeight: 1.6, color: "#555", maxWidth: 340 }}>{companyAddress}</div>
          </div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontSize: 19, fontWeight: 700, color: strong }}>Payslip</div>
          <div style={{ marginTop: 3, fontWeight: 600 }}>{period}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "100px 1.3fr 100px 1fr", gap: "9px 12px", margin: "30px 0 22px" }}>
        {details.map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <div style={{ color: "#555" }}>{label}</div>
            <div style={{ fontWeight: 600 }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ border }}>
        <div style={{ display: "grid", gridTemplateColumns: COLUMNS }}>
          <div style={{ borderRight: border }}>
            {heading("Income")}
            <div style={{ padding: "6px 10px" }}><Lines lines={earningLines(payslip)} style={listStyle} /></div>
          </div>
          <div style={{ borderRight: border }}>
            {heading("Deductions")}
            <div style={{ padding: "6px 10px" }}><Lines lines={deductionLines(payslip)} style={listStyle} /></div>
          </div>
          <div>
            {heading("Employer pays")}
            <div style={{ padding: "6px 10px" }}>
              <Lines lines={employerLines(payslip)} style={listStyle} />
            </div>
            {yearToDate && (
              <>
                {heading(yearToDate.complete ? "Year to date" : "Year to date in ZentraPay", true)}
                <div style={{ padding: "6px 10px" }}><Lines lines={yearToDate.lines} style={listStyle} /></div>
              </>
            )}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: COLUMNS, borderTop: border }}>
          <div style={{ borderRight: border }}><Row label="Total income" value={formatAmount(payslip.grossPay)} style={totalStyle} /></div>
          <div style={{ borderRight: border }}><Row label="Total deductions" value={formatAmount(payslip.totalDeductions)} style={totalStyle} /></div>
          <div />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: COLUMNS, borderTop: border, backgroundColor: tint }}>
          <div style={{ gridColumn: design.showEmployerCost ? "span 2" : "span 3", padding: 16 }}>
            <div style={{ fontWeight: 700, color: strong, fontSize: 13 }}>Net income</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: strong, marginTop: 2 }}>RM {formatAmount(payslip.netPay)}</div>
            {accountEnding && (
              <div style={{ marginTop: 6 }}>Paid to: {employee?.bankName || "Bank"} account ending {accountEnding}</div>
            )}
          </div>
          {design.showEmployerCost && (
            <div style={{ borderLeft: border, padding: "11px 10px" }}>
              <Row label="Total income" value={formatAmount(payslip.grossPay)} style={{ padding: "3px 0" }} />
              <Row label="Employer EPF, SOCSO, EIS" value={formatAmount(totalEmployerContributions(payslip))} style={{ padding: "3px 0 8px" }} />
              <Row label="Total employer cost" value={formatAmount(totalEmployerCost(payslip))} style={{ borderTop: border, paddingTop: 8, color: strong, fontSize: 13, fontWeight: 700 }} />
            </div>
          )}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, marginTop: 12, fontSize: 10.5, color: "#555" }}>
        <span>This is a computer-generated payslip. No signature is required.</span>
        <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>Private and confidential</span>
      </div>
      <div style={{ marginTop: 4, fontSize: 10.5, color: "#555" }}>Ref: {payslip.id}</div>
    </div>
  );
}
