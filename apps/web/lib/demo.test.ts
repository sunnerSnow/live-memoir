import { describe, expect, it } from "vitest";
import { geoOf, isIsoDay } from "@live-memoir/core";
import { demoShow, demoShows } from "./demo";

// 示範資料是手寫的,而且公開:打錯日期(例如 2027-1-9)會讓「去過/計畫」分錯,型別檢查抓不到
describe("示範資料", () => {
  const shows = demoShows();

  it("每一場的日期都是合法的 YYYY-MM-DD", () => {
    for (const s of shows) expect(isIsoDay(s.date), `${s.id} ${s.date}`).toBe(true);
  });

  // id 是照清單順序編的:把場次插在中間,別人存的網址就會指到別場。要加場次請加在最後面,並在這裡補一行
  it("已經給出去的網址還是指到同一場", () => {
    const at = (id: string) => { const s = demoShow(id); return s && `${s.date} ${s.artists[0]}`; };
    expect(at("demo-01")).toBe("2015-04-25 BIGBANG");
    expect(at("demo-06")).toBe("2019-02-01 Mr.Children");
    expect(at("demo-10")).toBe("2023-07-21 SEVENTEEN");
    expect(at("demo-18")).toBe("2025-02-27 米津玄師");
    expect(at("demo-21")).toBe("2027-01-09 YOASOBI");
    expect(shows.length).toBeGreaterThanOrEqual(21);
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

  it("不放會被當成事實、但沒有逐場查證的東西,也沒有照片", () => {
    for (const s of shows) {
      expect(s.setlist + s.merch, s.id).toBe("");
      expect(s.price, s.id).toBeNull();
      expect("photoKey" in s, s.id).toBe(false);
    }
  });
});
