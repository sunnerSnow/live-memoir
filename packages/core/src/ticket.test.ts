import { describe, expect, it } from "vitest";
import { hash, headlineSize, hue, initial, ticketColors, ticketHeadline, ticketVariant } from "./ticket";

describe("票根的長相", () => {
  it("雜湊值固定(改了既有票根的顏色全部會變)", () => {
    expect(hash("")).toBe(7);
    expect(hash("A")).toBe((7 * 37 + 65) % 3600);
    // 寫死的值:演算法(乘數、模數、逐字累加)有任何改動都會在這裡紅
    expect(hash("潮間帶")).toBe(1950);
    expect(hash("Kumo Parade")).toBe(2228);
    expect(hash("林予鹿2026.09.18")).toBe(553);
  });

  it("色相落在夜空那一段", () => {
    for (const name of ["潮間帶", "Night Ferry", "Kumo Parade", "林予鹿", "白晝電台", "南方四重奏", ""]) {
      expect(hue(name)).toBeGreaterThanOrEqual(190);
      expect(hue(name)).toBeLessThan(340);
    }
    expect(ticketColors("潮間帶").a).toBe(`hsl(${hue("潮間帶")} 90% 70%)`);
  });

  it("圖樣編號 0–4,同一場固定", () => {
    const v = ticketVariant("潮間帶", "2024-02-24");
    expect(v).toBe(hash("潮間帶2024.02.24") % 5);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(5);
  });

  it("大字用演出名稱,沒有才用藝人", () => {
    expect(ticketHeadline({ title: "滿潮 Final", artists: ["潮間帶"] })).toBe("滿潮 Final");
    expect(ticketHeadline({ title: "", artists: ["A", "B"] })).toBe("A、B");
  });

  it("字多就縮小", () => {
    expect(headlineSize("滿潮")).toBe("normal");
    expect(headlineSize("十週年「潮汐表」巡迴演唱會")).toBe("long");
    expect(headlineSize("Harbor Lights Tour")).toBe("normal");
    expect(headlineSize("第一次巡迴「退潮」安可加場特別公演台北站最終日")).toBe("xlong");
  });

  it("第一個字不會切壞", () => {
    expect(initial("𠮷野家")).toBe("𠮷");
    expect(initial("")).toBe("");
  });
});
