import { describe, expect, it } from "vitest";
import { payTrendLabel } from "@/domain/payTrend";

describe("payTrendLabel", () => {
  it.each([
    ["a rise", 27000, 26700, "1.1% more than November"],
    ["a fall", 24000, 24050, "0.2% less than November"],
    ["a doubling", 2000, 1000, "100.0% more than November"],
    ["no change", 24050, 24050, "About the same as November"],
    ["a change too small to show", 100001, 100000, "About the same as November"],
    ["a fall too small to show", 99999, 100000, "About the same as November"],
  ])("describes %s", (_, current, previous, label) => {
    expect(payTrendLabel(current, previous, "November")).toBe(label);
  });

  it.each([
    ["the earlier month has no pay", 27000, 0],
    ["this month has no pay", 0, 26700],
  ])("says nothing when %s", (_, current, previous) => {
    expect(payTrendLabel(current, previous, "November")).toBeUndefined();
  });
});
