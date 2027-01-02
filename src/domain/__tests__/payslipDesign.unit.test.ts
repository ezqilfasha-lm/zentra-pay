import { describe, expect, it } from "vitest";
import { accentPalette, defaultPayslipDesign, parsePayslipDesign } from "@/domain/payslipDesign";

describe("parsePayslipDesign", () => {
  it("uses the default design when nothing is stored", () => {
    expect(parsePayslipDesign(undefined)).toEqual(defaultPayslipDesign);
    expect(parsePayslipDesign(null)).toEqual(defaultPayslipDesign);
  });

  it("keeps a valid stored design", () => {
    const design = { template: "branded", accentColor: "#b78530", showEmployerCost: true, logo: "data:image/png;base64,AAAA" };
    expect(parsePayslipDesign(design)).toEqual(design);
  });

  it.each([
    ["an unknown template", { template: "fancy" }],
    ["a colour that is not a hex code", { accentColor: "red;background:url(x)" }],
    ["a logo hosted elsewhere", { logo: "https://example.com/logo.png" }],
    ["an SVG logo", { logo: "data:image/svg+xml;base64,AAAA" }],
  ])("ignores %s", (_case, stored) => {
    expect(parsePayslipDesign(stored)).toEqual(defaultPayslipDesign);
  });
});

describe("accentPalette", () => {
  it("keeps a colour that is already readable behind white text", () => {
    expect(accentPalette("#1a3a6b").strong).toBe("#1a3a6b");
  });

  it.each(["#b78530", "#ffffff", "#ffff00"])("darkens %s", (color) => {
    expect(accentPalette(color).strong < color).toBe(true);
  });
});
