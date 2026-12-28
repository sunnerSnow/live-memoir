import { describe, expect, it } from "vitest";
import { geoOf, isIsoDay } from "@live-memoir/core";
import { demoShow, demoShows } from "./demo";

// 示範資料是手寫的,而且公開:打錯日期(例如 2027-1-9)會讓「去過/計畫」分錯,型別檢查抓不到
describe("示範資料", () => {
  const shows = demoShows();

  it("每一場的日期都是合法的 YYYY-MM-DD", () => {
    for (const s of shows) expect(isIsoDay(s.date), `${s.id} ${s.date}`).toBe(true);
  });

  // id 是照清單順序編的:插在中間、對調、換掉哪一場,別人存的網址就會指到別場。
  // 要加場次請加在 lib/demo.ts 的最後面,並在這裡的最後面補一行
  it("已經給出去的網址還是指到同一場", () => {
    const byId = [...shows].sort((a, b) => a.id.localeCompare(b.id)).map((s) => `${s.id} ${s.date} ${s.artists.join("、")} ${s.venue}`);
    expect(byId).toEqual([
      "demo-01 2015-04-25 BIGBANG 奧林匹克體操競技場",
      "demo-02 2015-09-25 BIGBANG 台北小巨蛋",
      "demo-03 2016-03-06 BIGBANG 奧林匹克體操競技場",
      "demo-04 2017-01-07 BIGBANG 高尺天空巨蛋",
      "demo-05 2017-12-31 BIGBANG 高尺天空巨蛋",
      "demo-06 2019-02-01 Mr.Children 台北小巨蛋",
      "demo-07 2022-05-10 Mr.Children 東京巨蛋",
      "demo-08 2022-06-11 Mr.Children 日產體育場",
      "demo-09 2022-06-19 Mr.Children YANMAR STADIUM NAGAI",
      "demo-10 2023-07-21 SEVENTEEN 高尺天空巨蛋",
      "demo-11 2023-12-16 YOASOBI 高麗大學化汀體育館",
      "demo-12 2024-01-21 YOASOBI Zepp New Taipei",
      "demo-13 2024-03-30 SEVENTEEN 仁川亞運主競技場",
      "demo-14 2024-10-12 SEVENTEEN 高陽綜合運動場",
      "demo-15 2024-10-26 YOASOBI 京瓷巨蛋大阪",
      "demo-16 2024-11-09 YOASOBI 東京巨蛋",
      "demo-17 2025-02-08 YOASOBI 台北小巨蛋",
      "demo-18 2025-02-27 米津玄師 東京巨蛋",
      "demo-19 2025-03-15 米津玄師 台北小巨蛋",
      "demo-20 2025-03-23 米津玄師 INSPIRE Arena",
      "demo-21 2027-01-09 YOASOBI 台北大巨蛋",
    ]);
    expect(demoShow("demo-07")?.date).toBe("2022-05-10");
    expect(demoShow("demo-999")).toBeNull();
  });

  it("每一場都有藝人、演出名稱、場館,城市在地圖上找得到,國家是台日韓", () => {
    for (const s of shows) {
      expect(s.artists.length, s.id).toBeGreaterThan(0);
      expect(s.title && s.venue, s.id).toBeTruthy();
      expect(geoOf(s.city), `${s.id} ${s.city}`).not.toBeNull();
      expect(["TW", "JP", "KR"], s.id).toContain(s.country);
    }
  });

  it("不放會被當成事實、但沒有逐場查證的東西", () => {
    for (const s of shows) {
      expect(s.setlist + s.merch, s.id).toBe("");
      expect(s.price, s.id).toBeNull();
    }
  });
});
