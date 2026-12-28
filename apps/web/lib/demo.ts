import type { Show, ShowInput } from "@live-memoir/core";

/**
 * 示範用的回憶錄(`/demo`):不用登入就看得到,所以裡面**不能有任何人的紀錄**,也不從資料庫讀。
 *
 * - 藝人、演出名稱、日期、場館是**真的辦過(或已公布)的演唱會**,每一場都查證過(來源見 ADR-0009)。
 *   查不到確切日期與場館的不放;不寫歌單、票價這類會被當成事實的東西。
 * - 座位與心得是**虛構的**,頁面上有說明。沒有照片,也不用任何官方圖片。
 * - 要加場次:先查證,再加在最後面(id 是照順序編的,插在中間會讓別人存的網址指到別場)。
 */

const BLANK: ShowInput = {
  date: "", artists: [], title: "", venue: "", city: "", country: "", seat: "", note: "",
  doorTime: "", startTime: "", price: null, setlist: "", merch: "", status: null, saleDate: null,
};

const SHOWS: Partial<ShowInput>[] = [
  { date: "2015-04-25", artists: ["BIGBANG"], title: "2015 WORLD TOUR [MADE] IN SEOUL", venue: "奧林匹克體操競技場", city: "首爾", country: "KR", seat: "站席 B 區", note: "第一次飛出去看。" },
  { date: "2015-09-25", artists: ["BIGBANG"], title: "2015 WORLD TOUR [MADE] IN TAIPEI", venue: "台北小巨蛋", city: "台北", country: "TW", seat: "黃 2D 區 14 排 8 號" },
  { date: "2016-03-06", artists: ["BIGBANG"], title: "WORLD TOUR [MADE] FINAL IN SEOUL", venue: "奧林匹克體操競技場", city: "首爾", country: "KR", seat: "2 樓 34 區 9 排 5 號" },
  { date: "2017-01-07", artists: ["BIGBANG"], title: "BIGBANG10 THE CONCERT : 0.TO.10 FINAL IN SEOUL", venue: "高尺天空巨蛋", city: "首爾", country: "KR", seat: "3 樓 308 區 4 排 11 號" },
  { date: "2017-12-31", artists: ["BIGBANG"], title: "2017 CONCERT LAST DANCE IN SEOUL", venue: "高尺天空巨蛋", city: "首爾", country: "KR", seat: "站席 A 區", note: "跨年夜。" },
  { date: "2019-02-01", artists: ["Mr.Children"], title: "Tour 2018-19 重力と呼吸", venue: "台北小巨蛋", city: "台北", country: "TW", seat: "紅 1B 區 6 排 21 號", note: "等了好多年，終於來了。" },
  { date: "2022-05-10", artists: ["Mr.Children"], title: "30th Anniversary Tour 半世紀へのエントランス", venue: "東京巨蛋", city: "東京", country: "JP", seat: "1 塁側 23 通路 14 列 201 番" },
  { date: "2022-06-11", artists: ["Mr.Children"], title: "30th Anniversary Tour 半世紀へのエントランス", venue: "日產體育場", city: "橫濱", country: "JP", seat: "西スタンド 1 階 18 列 233 番" },
  { date: "2022-06-19", artists: ["Mr.Children"], title: "30th Anniversary Tour 半世紀へのエントランス", venue: "YANMAR STADIUM NAGAI", city: "大阪", country: "JP", seat: "バックスタンド 22 列 108 番", note: "巡迴最後一場。" },
  { date: "2023-07-21", artists: ["SEVENTEEN"], title: "TOUR 'FOLLOW' TO SEOUL", venue: "高尺天空巨蛋", city: "首爾", country: "KR", seat: "2 樓 215 區 7 排 3 號" },
  { date: "2023-12-16", artists: ["YOASOBI"], title: "ASIA TOUR 2023-2024 LIVE IN SEOUL", venue: "高麗大學化汀體育館", city: "首爾", country: "KR", seat: "站席" },
  { date: "2024-01-21", artists: ["YOASOBI"], title: "ASIA TOUR 2023-2024 LIVE IN TAIPEI", venue: "Zepp New Taipei", city: "新北", country: "TW", seat: "站席" },
  { date: "2024-03-30", artists: ["SEVENTEEN"], title: "TOUR 'FOLLOW' AGAIN TO INCHEON", venue: "仁川亞運主競技場", city: "仁川", country: "KR", seat: "E 區 12 排 30 號" },
  { date: "2024-10-12", artists: ["SEVENTEEN"], title: "[RIGHT HERE] WORLD TOUR IN GOYANG", venue: "高陽綜合運動場", city: "高陽", country: "KR", seat: "站席 C 區" },
  { date: "2024-10-26", artists: ["YOASOBI"], title: "5th ANNIVERSARY DOME LIVE 2024 “超現実”", venue: "京瓷巨蛋大阪", city: "大阪", country: "JP", seat: "スタンド下段 11 通路 20 列 305 番" },
  { date: "2024-11-09", artists: ["YOASOBI"], title: "5th ANNIVERSARY DOME LIVE 2024 “超現実”", venue: "東京巨蛋", city: "東京", country: "JP", seat: "アリーナ B8 ブロック 44 番" },
  { date: "2025-02-08", artists: ["YOASOBI"], title: "ASIA TOUR 2024-2025 “超現実” LIVE IN TAIPEI", venue: "台北小巨蛋", city: "台北", country: "TW", seat: "紫 2C 區 10 排 16 號" },
  { date: "2025-02-27", artists: ["米津玄師"], title: "2025 TOUR / JUNK", venue: "東京巨蛋", city: "東京", country: "JP", seat: "3 塁側 41 通路 8 列 512 番", note: "日本巡迴的最後一晚。" },
  { date: "2025-03-15", artists: ["米津玄師"], title: "2025 WORLD TOUR / JUNK", venue: "台北小巨蛋", city: "台北", country: "TW", seat: "紅 2A 區 3 排 12 號" },
  { date: "2025-03-23", artists: ["米津玄師"], title: "2025 WORLD TOUR / JUNK", venue: "INSPIRE Arena", city: "仁川", country: "KR", seat: "2 樓 207 區 5 排 9 號" },
  // 已公布、還沒辦的一場:日期到之前在「計畫」那一頁,過了就自動變成去過的(那之後「計畫」會是空的,除非再加)
  { date: "2027-01-09", artists: ["YOASOBI"], title: "ASIA 10-CITY DOME & STADIUM TOUR 2026-2027 “SUPER PLANET”", venue: "台北大巨蛋", city: "台北", country: "TW", status: "bought", seat: "B1 內野 112 區 9 排 4 號" },
];

/** 示範的所有場次。id 是 `demo-01` 這種,不是資料庫的 id */
export function demoShows(): Show[] {
  return SHOWS.map((s, i) => ({ ...BLANK, ...s, id: `demo-${String(i + 1).padStart(2, "0")}` }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function demoShow(id: string): Show | null {
  return demoShows().find((s) => s.id === id) ?? null;
}
