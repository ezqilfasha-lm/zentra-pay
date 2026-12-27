import { describe, expect, it } from "vitest";
import { fitToPage } from "@/lib/fitToPage";

const a4 = { width: 210, height: 297 };

describe("fitToPage", () => {
  it("fills the page width when the content is short enough", () => {
    expect(fitToPage({ width: 1000, height: 1000 }, a4)).toEqual({ x: 0, width: 210, height: 210 });
  });

  it("shrinks and centres long content so nothing is cut off", () => {
    expect(fitToPage({ width: 1000, height: 2970 }, a4)).toEqual({ x: 55, width: 100, height: 297 });
  });
});
