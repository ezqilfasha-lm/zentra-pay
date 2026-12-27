const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const SIGNED_PAYSLIP_PATH = new RegExp(`^/storage/v1/object/sign/payslips/(${UUID})/(${UUID})\\.pdf$`, "i");

export const EMAIL_NOT_SET_UP = "Payslip emails are not set up yet. Please contact ZentraPay support.";

export interface PayslipLink {
  url: string;
  companyId: string;
  payslipId: string;
}

export function parsePayslipLink(value: unknown, supabaseUrl: string): PayslipLink | null {
  try {
    const url = new URL(String(value));
    if (url.origin !== new URL(supabaseUrl).origin || !url.searchParams.get("token")) return null;
    const match = SIGNED_PAYSLIP_PATH.exec(url.pathname);
    return match && { url: url.toString(), companyId: match[1].toLowerCase(), payslipId: match[2].toLowerCase() };
  } catch {
    return null;
  }
}

export function isEmailAddress(value: unknown): value is string {
  return typeof value === "string" && /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(value);
}

export function describeSendFailure(status: number, providerMessage: unknown): string {
  const message = String(providerMessage ?? "").toLowerCase();
  if (message.includes("testing emails") || message.includes("domain is not verified")) {
    return "Emails cannot be sent to employees yet because the sending domain is not set up. Please contact ZentraPay support.";
  }
  if (status === 401 || status === 403) return EMAIL_NOT_SET_UP;
  if (status === 429) return "Too many emails were sent. Please try again later.";
  if (status === 400 || status === 422) return "This email address was not accepted. Please check it and try again.";
  return "The email service is not responding. Please try again later.";
}
