import { describe, expect, it } from "vitest";
import { SCAN_BATCH_MAX, SCAN_MONTHLY_DEFAULT, batchPlan, usageMonth, scanMonthlyLimit, scansLeft } from "./quota";

describe("票券辨識的每月用量", () => {
  it("上限:沒填或亂填用預設值,0 表示不開放", () => {
    expect(scanMonthlyLimit(undefined)).toBe(SCAN_MONTHLY_DEFAULT);
    expect(scanMonthlyLimit("")).toBe(SCAN_MONTHLY_DEFAULT);
    expect(scanMonthlyLimit("abc")).toBe(SCAN_MONTHLY_DEFAULT);
    expect(scanMonthlyLimit("-5")).toBe(SCAN_MONTHLY_DEFAULT);
    expect(scanMonthlyLimit("1.5")).toBe(SCAN_MONTHLY_DEFAULT);
    expect(scanMonthlyLimit("9999999")).toBe(SCAN_MONTHLY_DEFAULT);
    expect(scanMonthlyLimit(" 30 ")).toBe(30);
    expect(scanMonthlyLimit("0")).toBe(0);
  });

  it("月份:跨月、跨年各算各的", () => {
    expect(usageMonth("2026-12-31")).toBe("2026-12");
    expect(usageMonth("2027-01-01")).toBe("2027-01");
  });

  it("剩幾張:不會是負的", () => {
    expect(scansLeft(60, 0)).toBe(60);
    expect(scansLeft(60, 59)).toBe(1);
    expect(scansLeft(60, 60)).toBe(0);
    expect(scansLeft(60, 75)).toBe(0);
    expect(scansLeft(0, 0)).toBe(0);
  });
});

describe("批次:這次收幾張、辨識幾張", () => {
  it("一次最多 10 張,多的不收", () => {
    expect(batchPlan(3, 0, 60)).toEqual({ take: 3, scan: 3, dropped: 0 });
    expect(batchPlan(14, 0, 60)).toEqual({ take: SCAN_BATCH_MAX, scan: SCAN_BATCH_MAX, dropped: 4 });
  });
  it("清單上已經有的也算在 10 張裡", () => {
    expect(batchPlan(5, 8, 60)).toEqual({ take: 2, scan: 2, dropped: 3 });
    expect(batchPlan(5, 10, 60)).toEqual({ take: 0, scan: 0, dropped: 5 });
  });
  it("這個月剩的不夠:照片照收,超過的不辨識", () => {
    expect(batchPlan(6, 0, 2)).toEqual({ take: 6, scan: 2, dropped: 0 });
    expect(batchPlan(6, 0, 0)).toEqual({ take: 6, scan: 0, dropped: 0 });
  });
  it("0 張", () => {
    expect(batchPlan(0, 0, 60)).toEqual({ take: 0, scan: 0, dropped: 0 });
  });
});
