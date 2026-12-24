import { describe, expect, it } from "vitest";
import { starLayout, starStagger, starZoomLevels } from "./sky";

describe("星空的排法", () => {
  it("一顆就在正中間,沒有就是空的", () => {
    expect(starLayout(0)).toEqual([]);
    expect(starLayout(1)).toEqual([{ x: 0, y: 0 }]);
  });

  it("越晚的越外圈,而且都在圓內", () => {
    for (const n of [2, 16, 300]) {
      const radii = starLayout(n).map((p) => Math.hypot(p.x, p.y));
      for (let i = 1; i < n; i += 1) expect(radii[i]!).toBeGreaterThan(radii[i - 1]!);
      expect(radii[n - 1]!).toBeLessThan(1);
    }
  });

  it("均勻鋪開:最近的兩顆不會擠在一起(16 場時間距至少是圓半徑的四分之一)", () => {
    const p = starLayout(16);
    let nearest = Infinity;
    for (let i = 0; i < p.length; i += 1)
      for (let j = i + 1; j < p.length; j += 1) nearest = Math.min(nearest, Math.hypot(p[i]!.x - p[j]!.x, p[i]!.y - p[j]!.y));
    expect(nearest).toBeGreaterThan(0.25);
  });

  it("四個象限都有星星,不會擠在一邊", () => {
    const p = starLayout(16);
    const quadrants = new Set(p.map((s) => `${s.x >= 0}${s.y >= 0}`));
    expect(quadrants.size).toBe(4);
  });

  it("亮起來的間隔:少的時候 140ms,多了就加快", () => {
    expect(starStagger(5)).toBe(140);
    expect(starStagger(300)).toBe(10);
    expect(starStagger(0)).toBe(140);
  });

  it("放大的級數:場次少不用放大,多了就一級一級加到點擊範圍夠 44px", () => {
    expect(starZoomLevels(0)).toEqual([1]);
    expect(starZoomLevels(14)).toEqual([1]);
    expect(starZoomLevels(16)).toEqual([1, 1.6]);
    for (const n of [50, 300, 1000]) {
      const top = starZoomLevels(n).at(-1)!;
      // 最小的舞台(250px)放到最大時,點擊範圍至少 44px
      expect((250 * top * 0.68) / Math.sqrt(n)).toBeGreaterThanOrEqual(44);
    }
    // 舞台比較大的螢幕不需要那麼多級
    expect(starZoomLevels(100, 600)).toEqual([1, 1.6]);
    // 場次再多也不會沒完沒了
    expect(starZoomLevels(1_000_000).length).toBe(7);
  });
});
