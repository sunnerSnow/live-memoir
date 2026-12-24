import { describe, expect, it } from "vitest";
import { applyFilters, calendarYears, daysBetween, filterOptions, merchOf, songsOf, splitByToday, summarize, tally, todayIn } from "./memoir";

const show = (date: string, artist: string, city = "台北", extra: object = {}) => ({
  date, artists: [artist], venue: `${city}場館`, city, country: "", price: null as number | null, setlist: "", merch: "", ...extra,
});
const shows = [
  show("2019-03-16", "潮間帶"),
  show("2022-12-03", "潮間帶", "台北", { price: 2800, setlist: "1. 退潮\n2、滿潮", merch: "應援毛巾 600\n貼紙" }),
  show("2023-04-15", "Kumo Parade", "東京", { setlist: "退潮" }),
  show("2030-01-01", "林予鹿", "高雄"),
];

describe("日期", () => {
  it("今天依時區算", () => {
    const utcEvening = new Date("2024-02-24T17:00:00Z");
    expect(todayIn("Asia/Taipei", utcEvening)).toBe("2024-02-25");
    expect(todayIn("UTC", utcEvening)).toBe("2024-02-24");
  });
  it("相差天數", () => {
    expect(daysBetween("2024-02-24", "2024-03-01")).toBe(6);
    expect(daysBetween("2024-03-01", "2024-02-24")).toBe(-6);
    expect(daysBetween("2024-02-24", "2024-02-24")).toBe(0);
  });
  it("今天的場次算去過", () => {
    const r = splitByToday(shows, "2023-04-15");
    expect(r.past.length).toBe(3);
    expect(r.upcoming.map((s) => s.date)).toEqual(["2030-01-01"]);
  });
});

describe("篩選", () => {
  it("條件可以疊加", () => {
    expect(applyFilters(shows, { year: "2022", artist: "", city: "", country: "" }).length).toBe(1);
    expect(applyFilters(shows, { year: "", artist: "潮間帶", city: "台北", country: "" }).length).toBe(2);
    expect(applyFilters(shows, { year: "2023", artist: "潮間帶", city: "", country: "" }).length).toBe(0);
  });
  it("依國家篩選:沒記國家的從城市推算,有記的以記的為準", () => {
    const none = { year: "", artist: "", city: "" };
    expect(applyFilters(shows, { ...none, country: "TW" }).map((s) => s.date)).toEqual(["2019-03-16", "2022-12-03", "2030-01-01"]);
    expect(applyFilters(shows, { ...none, country: "JP" }).map((s) => s.date)).toEqual(["2023-04-15"]);
    expect(applyFilters(shows, { ...none, country: "KR" })).toEqual([]);
    const marked = [show("2024-01-01", "a", "某個小鎮", { country: "KR" }), show("2024-01-02", "b", "倫敦")];
    expect(applyFilters(marked, { ...none, country: "KR" }).map((s) => s.date)).toEqual(["2024-01-01"]);
    expect(filterOptions(marked).countries).toEqual([["KR", 1]]);
    expect(filterOptions(shows).countries).toEqual([["TW", 3], ["JP", 1]]);
  });
  it("選項帶場次數,年份新的在前", () => {
    const o = filterOptions(shows.slice(0, 3));
    expect(o.years.map((y) => y[0])).toEqual(["2023", "2022", "2019"]);
    expect(o.artists[0]).toEqual(["潮間帶", 2]);
  });
  it("空字串不列入", () => {
    expect(tally(["a", "", "a", "b"])).toEqual([["a", 2], ["b", 1]]);
  });
});

describe("歌單與周邊", () => {
  it("去掉編號", () => {
    expect(songsOf("1. 退潮\n2、滿潮\n 3) 潮汐表 \n\n安可\n12.潮間帶")).toEqual(["退潮", "滿潮", "潮汐表", "安可", "潮間帶"]);
  });
  it("數字開頭的歌名不會被當成編號", () => {
    expect(songsOf("7 Years\n3.14\n1. 7 Years\n1989")).toEqual(["7 Years", "3.14", "7 Years", "1989"]);
  });
  it("編號後面直接接數字開頭的歌名", () => {
    expect(songsOf("1、22歲\n2)1999\n3）7 Years")).toEqual(["22歲", "1999", "7 Years"]);
  });
  it("一長串空白不會卡住", () => {
    const started = Date.now();
    expect(merchOf(`a${" ".repeat(7900)}b`)).toEqual([{ name: `a${" ".repeat(7900)}b`, price: 0 }]);
    expect(merchOf(`毛巾${"　 ".repeat(3000)}600`)).toEqual([{ name: "毛巾", price: 600 }]);
    expect(Date.now() - started).toBeLessThan(200);
  });
  it("只有數字或沒有名稱的行,整行當名稱", () => {
    expect(merchOf("600\n$300\n毛巾600\n限定版 2024 場刊")).toEqual([
      { name: "600", price: 0 }, { name: "$300", price: 0 }, { name: "毛巾", price: 600 }, { name: "限定版 2024 場刊", price: 0 },
    ]);
  });
  it("行尾數字是價格", () => {
    expect(merchOf("應援毛巾 600\nT 恤 NT$1,200\nタオル ¥2500円\n貼紙")).toEqual([
      { name: "應援毛巾", price: 600 }, { name: "T 恤", price: 1200 }, { name: "タオル", price: 2500 }, { name: "貼紙", price: 0 },
    ]);
  });
});

describe("統計", () => {
  it("數量、排行、花費", () => {
    const s = summarize(shows.slice(0, 3));
    expect(s.shows).toBe(3);
    expect(s.artists).toEqual([["潮間帶", 2], ["Kumo Parade", 1]]);
    expect(s.cities.length).toBe(2);
    expect(s.years).toEqual([["2019", 1], ["2022", 1], ["2023", 1]]);
    expect(s.songs[0]).toEqual(["退潮", 2]);
    expect(s.spend).toBe(3400);
  });

  it("同一個城市的不同寫法算同一個", () => {
    const s = summarize([show("2020-01-01", "甲", "台北"), show("2020-02-01", "乙", "臺北市"), show("2020-03-01", "丙", "Taipei")]);
    expect(s.cities).toEqual([["台北", 3]]);
  });
});

describe("月份表", () => {
  it("新的年在前,沒紀錄的年也列出", () => {
    const c = calendarYears(shows.slice(0, 3));
    expect(c.map((y) => y.year)).toEqual([2023, 2022, 2021, 2020, 2019]);
    expect(c[0]?.months[3]?.length).toBe(1);
    expect(c[2]?.months.every((m) => m.length === 0)).toBe(true);
    expect(calendarYears([])).toEqual([]);
  });
});
