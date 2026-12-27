import { describe, expect, it } from "vitest";
import {
  describeSendFailure,
  EMAIL_NOT_SET_UP,
  isEmailAddress,
  parsePayslipLink,
} from "../../../supabase/functions/_shared/payslipEmail";

const host = "https://project.supabase.co";
const company = "44d5fec5-25d3-4a39-8299-d35daab121c6";
const payslip = "9ef34ed7-c48e-4c86-b10e-b153658eabfb";
const path = `/storage/v1/object/sign/payslips/${company}/${payslip}.pdf`;

describe("parsePayslipLink", () => {
  it("reads the company and payslip from a signed link", () => {
    const url = `${host}${path}?token=abc`;
    expect(parsePayslipLink(url, host)).toEqual({ url, companyId: company, payslipId: payslip });
  });

  it.each([
    ["another site", `https://evil.example${path}?token=abc`],
    ["plain http", `http://project.supabase.co${path}?token=abc`],
    ["another bucket", `${host}/storage/v1/object/sign/backups/${company}/${payslip}.pdf?token=abc`],
    ["an unsigned link", `${host}${path}`],
    ["extra path segments", `${host}/storage/v1/object/sign/payslips/x/../${company}/more/${payslip}.pdf?token=abc`],
    ["a non-link", "hello"],
    ["nothing", undefined],
  ])("refuses %s", (_case, url) => {
    expect(parsePayslipLink(url, host)).toBeNull();
  });
});

describe("isEmailAddress", () => {
  it("accepts one address", () => expect(isEmailAddress("nurse@clinic.com.my")).toBe(true));
  it.each(["", "nurse", "a@b", "a@b.com, c@d.com", "Nurse <a@b.com>", null, ["a@b.com"]])("refuses %j", (value) => {
    expect(isEmailAddress(value)).toBe(false);
  });
});

describe("describeSendFailure", () => {
  it.each([
    [403, "You can only send testing emails to your own email address (x@y.com).", /sending domain is not set up/],
    [403, "The clinic.com domain is not verified.", /sending domain is not set up/],
    [401, "API key is invalid", new RegExp(EMAIL_NOT_SET_UP)],
    [429, "Too many requests", /try again later/],
    [422, "Invalid `to` field", /not accepted/],
    [500, undefined, /not responding/],
  ])("explains status %i", (status, message, expected) => {
    expect(describeSendFailure(status, message)).toMatch(expected);
  });
});
