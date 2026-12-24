import { describe, expect, it } from "vitest";
import { cityName, geoOf } from "./city";
import { crossesPacific, igniteInterval, mapPlan, spreadCircles } from "./geo";
import { applyFilters, filterOptions } from "./memoir";

describe("城市座標", () => {
  it("同一個城市的各種寫法", () => {
    expect(geoOf("台北")).toEqual([25.04, 121.56]);
    expect(geoOf(" 臺北市 ")).toEqual(geoOf("台北"));
    expect(geoOf("Taipei")).toEqual(geoOf("台北"));
    expect(geoOf("東京都")).toEqual(geoOf("東京"));
  });
  it("名字本身以「都、府」結尾的城市不會被砍掉", () => {
    expect(geoOf("京都")).toEqual([35.01, 135.77]);
    expect(geoOf("京都市")).toEqual(geoOf("京都"));
    expect(geoOf("京都府")).toEqual(geoOf("京都"));
    expect(cityName("京都")).toBe("京都");
  });
  it("標準名稱:不同寫法歸成同一個,不認得的照原樣", () => {
    expect(cityName(" 臺北市 ")).toBe("台北");
    expect(cityName("Taipei")).toBe("台北");
    expect(cityName("横浜")).toBe("橫濱");
    expect(cityName("新北")).toBe("新北");
    // 台北縣是現在的新北,不能因為去掉「縣」就算進台北
    expect(cityName("臺北縣")).toBe("新北");
    expect(cityName("台北縣")).toBe("新北");
    expect(cityName(" 某個小鎮 ")).toBe("某個小鎮");
    expect(cityName("臺西")).toBe("台西");
    expect(cityName("臺東縣")).toBe("台東");
    expect(cityName("constructor")).toBe("constructor");
    expect(cityName("")).toBe("");
  });
  it("不認得的回 null,物件原型上的名字也不算", () => {
    expect(geoOf("某個小鎮")).toBeNull();
    expect(geoOf("")).toBeNull();
    expect(geoOf("constructor")).toBeNull();
    expect(geoOf("toString")).toBeNull();
  });
});

describe("地圖的計畫", () => {
  const shows = [
    { date: "2019-03-16", city: "台北", artists: ["潮間帶"] },
    { date: "2020-01-11", city: "某個小鎮", artists: ["潮間帶"] },
    { date: "2023-04-15", city: "東京", artists: ["Kumo Parade", "Night Ferry"] },
    { date: "2024-01-01", city: "", artists: ["林予鹿"] },
    { date: "2024-10-12", city: "台北", artists: ["白晝電台"] },
  ];
  it("放得上的、放不上的、點亮順序", () => {
    const plan = mapPlan(shows);
    expect(plan.cities.map((c) => [c.name, c.count])).toEqual([["台北", 2], ["東京", 1]]);
    expect(plan.lost).toEqual(["某個小鎮"]);
    expect(plan.steps).toEqual([
      { date: "2019-03-16", city: "台北", label: "潮間帶" },
      { date: "2023-04-15", city: "東京", label: "Kumo Parade、Night Ferry" },
      { date: "2024-10-12", city: "台北", label: "白晝電台" },
    ]);
  });
  it("同一個城市的不同寫法合成一顆光點,篩選和選單也一樣", () => {
    const mixed = [
      { date: "2019-03-16", city: "台北", country: "", artists: ["a"] },
      { date: "2020-01-01", city: "臺北市", country: "", artists: ["b"] },
      { date: "2021-01-01", city: "Taipei", country: "", artists: ["c"] },
      { date: "2022-01-01", city: "東京", country: "", artists: ["d"] },
    ];
    const plan = mapPlan(mixed);
    expect(plan.cities.map((c) => [c.name, c.count])).toEqual([["台北", 3], ["東京", 1]]);
    expect(plan.steps.map((s) => s.city)).toEqual(["台北", "台北", "台北", "東京"]);
    expect(applyFilters(mixed, { year: "", artist: "", city: "台北", country: "" })).toHaveLength(3);
    expect(filterOptions(mixed).cities).toEqual([["台北", 3], ["東京", 1]]);
  });
  it("沒有場次", () => {
    expect(mapPlan([])).toEqual({ cities: [], lost: [], steps: [] });
  });
  it("跨太平洋的組合改以太平洋為中心", () => {
    expect(crossesPacific([121.56, -118.24])).toBe(true); // 台北、洛杉磯
    expect(crossesPacific([121.56, 139.76, -74.01])).toBe(true); // 台北、東京、紐約
    expect(crossesPacific([121.56, 139.76])).toBe(false); // 台北、東京
    expect(crossesPacific([-0.13, 2.35, -74.01])).toBe(false); // 倫敦、巴黎、紐約:隔的是大西洋
    expect(crossesPacific([121.56, -0.13])).toBe(false); // 台北、倫敦
    expect(crossesPacific([121.56])).toBe(false);
    expect(crossesPacific([])).toBe(false);
  });
  it("點亮的間隔有上下限", () => {
    expect(igniteInterval(1)).toBe(520);
    expect(igniteInterval(40)).toBe(300);
    expect(igniteInterval(1000)).toBe(140);
    expect(igniteInterval(0)).toBe(520);
  });
});

describe("光點錯開", () => {
  const overlaps = (circles: { r: number }[], at: { x: number; y: number }[], gap: number) => {
    let n = 0;
    for (let i = 0; i < at.length; i += 1)
      for (let j = i + 1; j < at.length; j += 1)
        if (Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y) < circles[i]!.r + circles[j]!.r + gap - 0.5) n += 1;
    return n;
  };

  it("沒有重疊就不動", () => {
    const c = [{ x: 0, y: 0, r: 20 }, { x: 100, y: 0, r: 20 }];
    expect(spreadCircles(c)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
  });

  it("擠在一起的全部推開", () => {
    // 台北、新北、桃園、基隆擠在十幾個像素內,再加一個幾乎重疊的東京與橫濱
    const c = [
      { x: 200, y: 200, r: 50 }, { x: 196, y: 203, r: 30 }, { x: 188, y: 204, r: 27 }, { x: 207, y: 197, r: 27 },
      { x: 420, y: 90, r: 38 }, { x: 418, y: 94, r: 27 },
    ];
    const at = spreadCircles(c);
    expect(overlaps(c, at, 4)).toBe(0);
  });

  it("大的幾乎不動,小的讓位", () => {
    const c = [{ x: 0, y: 0, r: 50 }, { x: 10, y: 0, r: 20 }];
    const at = spreadCircles(c);
    expect(Math.hypot(at[0]!.x, at[0]!.y)).toBeLessThan(Math.hypot(at[1]!.x - 10, at[1]!.y));
    expect(Math.hypot(at[0]!.x, at[0]!.y)).toBeLessThan(15);
  });

  it("完全同一點也分得開,而且結果固定", () => {
    const c = [{ x: 5, y: 5, r: 20 }, { x: 5, y: 5, r: 20 }, { x: 5, y: 5, r: 20 }];
    const at = spreadCircles(c);
    expect(overlaps(c, at, 4)).toBe(0);
    expect(spreadCircles(c)).toEqual(at);
    expect(at.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });
});
