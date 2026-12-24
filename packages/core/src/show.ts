/**
 * 一場演出(Show)的資料形狀與表單驗證(純函式)。
 *
 * 日期一律是 `YYYY-MM-DD` 字串,不用 Date:演出日期是「那個地方的那一天」,
 * 換成 Date 之後會被伺服器與瀏覽器的時區各自解讀,差一天的錯很難查。
 */

import { geoOf } from "./city";
import { COUNTRY_UNSET, isCountryCode, settleCountry } from "./places";

/** 票券計畫的狀態。值與 packages/db 的 schema 手動保持同步(db 與 core 互不依賴)。 */
export const TICKET_STATUSES = ["wish", "lottery", "bought"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  wish: "想去",
  lottery: "已登記抽選",
  bought: "已買到",
};

export type ShowInput = {
  date: string;
  /** 至少一組;第一組決定票根的顏色與圖樣 */
  artists: string[];
  title: string;
  venue: string;
  city: string;
  /** 國家代碼(TW / JP / KR);其他國家或沒填是空字串。顯示與篩選用 places.ts 的 `showCountry`(沒記會從城市推算) */
  country: string;
  seat: string;
  note: string;
  /** HH:MM,沒填是空字串 */
  doorTime: string;
  startTime: string;
  /** 整數,不記幣別(見 docs/domain-model.md) */
  price: number | null;
  /** 一行一首 */
  setlist: string;
  /** 一行一樣,後面可以帶價格 */
  merch: string;
  status: TicketStatus | null;
  saleDate: string | null;
};

export type Show = ShowInput & { id: string };

export type ShowField = keyof ShowInput;
export type ShowParse =
  | { ok: true; value: ShowInput }
  | { ok: false; errors: Partial<Record<ShowField, string>> };

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const LIMITS = { short: 200, note: 1000, long: 8000, artists: 12 } as const;

/** 是不是真的存在的日期(2023-02-30 不算) */
export function isIsoDay(v: string): boolean {
  const m = DAY.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || y > 2200) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * 「A、B；C」→ ["A","B","C"];去空白、去重複。
 * 不用 `/` 和半形逗號切:「AC/DC」「Tyler, the Creator」是一組藝人的名字。
 */
export function splitArtists(text: string): string[] {
  const seen = new Set<string>();
  for (const part of text.split(/[、;；|，\n]/)) {
    const name = part.trim();
    if (name) seen.add(name);
  }
  return [...seen];
}

function text(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * 驗證表單(或匯入檔的一列)。錯誤訊息直接給使用者看。
 *
 * 鍵名對應表單欄位:date / artists(字串或陣列)/ title / venue / city / seat / note /
 * doorTime / startTime / price / setlist / merch / status / saleDate / country。
 */
export function parseShowInput(raw: Record<string, unknown>): ShowParse {
  const errors: Partial<Record<ShowField, string>> = {};

  const date = text(raw.date);
  if (!isIsoDay(date)) errors.date = "請選一個日期";

  const artists = Array.isArray(raw.artists)
    ? splitArtists(raw.artists.filter((a): a is string => typeof a === "string").join("、"))
    : splitArtists(text(raw.artists));
  if (artists.length === 0) errors.artists = "請填至少一組藝人";
  else if (artists.length > LIMITS.artists) errors.artists = `最多 ${LIMITS.artists} 組藝人`;
  else if (artists.some((a) => a.length > LIMITS.short)) errors.artists = "藝人名稱太長了";

  const short = (key: "title" | "venue" | "city" | "seat", label: string) => {
    const v = text(raw[key]);
    if (v.length > LIMITS.short) errors[key] = `${label}最多 ${LIMITS.short} 個字`;
    return v;
  };
  const title = short("title", "演出名稱");
  const venue = short("venue", "場館");
  const city = short("city", "城市");
  const seat = short("seat", "座位");

  // 沒有這個鍵(舊的備份檔)或空字串都算「沒填」。存進去的值會和城市對齊(見 settleCountry)
  const countryText = text(raw.country);
  const country = settleCountry(countryText, city);
  if (countryText === COUNTRY_UNSET) {
    // 表單上國家還沒選:城市認得(或沒填城市)就不用選,認不出來才請使用者選,不替他猜
    if (city !== "" && country === "" && geoOf(city) === null) errors.country = "請選國家；不在台灣、日本、韓國就選「其他」";
  } else if (countryText !== "" && !isCountryCode(countryText)) {
    errors.country = "國家不正確，請重新選一次";
  }

  const note = text(raw.note);
  if (note.length > LIMITS.note) errors.note = `心得最多 ${LIMITS.note} 個字`;

  const time = (key: "doorTime" | "startTime") => {
    const v = text(raw[key]);
    if (v !== "" && !TIME.test(v)) errors[key] = "時間請用 24 小時制，例如 19:30";
    return v;
  };
  const doorTime = time("doorTime");
  const startTime = time("startTime");

  let price: number | null = null;
  const priceText = typeof raw.price === "number" ? String(raw.price) : text(raw.price);
  if (priceText !== "") {
    const digits = priceText.replace(/[,\s]|NT\$|[$¥元円]/g, "");
    if (!/^\d{1,9}$/.test(digits)) errors.price = "票價只填數字";
    else price = Number(digits);
  }

  const long = (key: "setlist" | "merch", label: string) => {
    const v = typeof raw[key] === "string" ? (raw[key] as string).replace(/\r\n?/g, "\n").trim() : "";
    if (v.length > LIMITS.long) errors[key] = `${label}太長了`;
    return v;
  };
  const setlist = long("setlist", "歌單");
  const merch = long("merch", "周邊");

  const statusText = text(raw.status);
  let status: TicketStatus | null = null;
  if (statusText !== "") {
    if ((TICKET_STATUSES as readonly string[]).includes(statusText)) status = statusText as TicketStatus;
    else errors.status = "票券狀態不正確";
  }

  const saleText = text(raw.saleDate);
  let saleDate: string | null = null;
  if (saleText !== "") {
    if (isIsoDay(saleText)) saleDate = saleText;
    else errors.saleDate = "開賣日不是正確的日期";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { date, artists, title, venue, city, country, seat, note, doorTime, startTime, price, setlist, merch, status, saleDate },
  };
}
