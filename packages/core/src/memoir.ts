/**
 * 從一疊場次算出回憶錄各個畫面要的東西(純函式):篩選、統計、月份表、倒數。
 * 輸入的場次一律假設已依日期由舊到新排好。
 */
import { cityName } from "./city";
import { showCountry } from "./places";
import type { Show } from "./show";

type Dated = Pick<Show, "date">;

/** 某個時區的今天,`YYYY-MM-DD`。伺服器在 UTC,使用者在台灣,不能直接用 new Date() 的日期 */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

/** `to` 比 `from` 晚幾天(早就是負的) */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** 今天(含)以前是去過的,明天以後是計畫中的 */
export function splitByToday<T extends Dated>(shows: readonly T[], today: string): { past: T[]; upcoming: T[] } {
  const past: T[] = [];
  const upcoming: T[] = [];
  for (const s of shows) (s.date <= today ? past : upcoming).push(s);
  return { past, upcoming };
}

export const yearOf = (iso: string) => Number(iso.slice(0, 4));
export const monthOf = (iso: string) => Number(iso.slice(5, 7));
export const dayOf = (iso: string) => Number(iso.slice(8, 10));
/** 2024-02-24 → 2024.02.24 */
export const dotted = (iso: string) => iso.replaceAll("-", ".");

/** 出現次數,多的在前;次數相同維持先出現的順序。空字串不算 */
export function tally(values: Iterable<string>): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** `country` 是國家代碼(TW / JP / KR) */
export type Filters = { year: string; artist: string; city: string; country: string };

export function applyFilters<T extends Pick<Show, "date" | "artists" | "city" | "country">>(shows: readonly T[], f: Filters): T[] {
  return shows.filter(
    (s) =>
      (!f.year || s.date.startsWith(`${f.year}-`)) &&
      (!f.artist || s.artists.includes(f.artist)) &&
      (!f.country || showCountry(s) === f.country) &&
      (!f.city || cityName(s.city) === cityName(f.city)),
  );
}

/** 篩選選單的選項(各自的場次數),年份由新到舊 */
export function filterOptions(shows: readonly Pick<Show, "date" | "artists" | "city" | "country">[]) {
  return {
    years: tally(shows.map((s) => s.date.slice(0, 4))).sort((a, b) => b[0].localeCompare(a[0])),
    artists: tally(shows.flatMap((s) => s.artists)),
    cities: tally(shows.map((s) => cityName(s.city))),
    /** 代碼與場次數;沒記國家的場次會從城市推算,推不出來的不列 */
    countries: tally(shows.map((s) => showCountry(s))),
  };
}

/**
 * 歌單文字 → 歌名;去掉開頭的編號(「1. 」「2、」「3)」)。
 * 數字後面要有標點才算編號:「7 Years」「3.14」這種數字開頭的歌名不能被吃掉。
 * 只有句點後面不准接數字(那是小數點);「1、22歲」「2)1999」的頓號與括號一定是編號。
 */
export function songsOf(setlist: string): string[] {
  return setlist
    .split("\n")
    .map((line) => line.replace(/^\s*\d{1,3}(?:\.(?!\d)|[、)）])\s*/, "").trim())
    .filter(Boolean);
}

export type MerchItem = { name: string; price: number };

/**
 * 周邊文字 → 品項;行尾的數字當價格(「應援毛巾 600」「T 恤 NT$1,200」「タオル ¥2500円」)。
 *
 * 從行尾往前手動掃,不用一條正規式:`名稱 + 空白 + 幣別 + 數字` 寫成正規式會有好幾段可以互相
 * 讓位的量詞,遇到一長串空白就指數級回溯,一行字可以把伺服器卡住幾十秒。
 */
export function merchOf(merch: string): MerchItem[] {
  return merch
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const body = line.endsWith("元") || line.endsWith("円") ? line.slice(0, -1).trimEnd() : line;
      let start = body.length;
      while (start > 0 && "0123456789,".includes(body[start - 1] as string)) start -= 1;
      const digits = body.slice(start).replaceAll(",", "");
      let name = body.slice(0, start).trimEnd();
      for (const sign of ["NT$", "$", "¥"]) {
        if (name.endsWith(sign)) {
          name = name.slice(0, -sign.length).trimEnd();
          break;
        }
      }
      // 沒有數字、數字太長(不是價格)、或整行只有數字:整行當名稱
      if (digits === "" || digits.length > 9 || name === "") return { name: line, price: 0 };
      return { name, price: Number(digits) };
    });
}

export type Summary = {
  shows: number;
  artists: [string, number][];
  venues: [string, number][];
  cities: [string, number][];
  /** 由舊到新 */
  years: [string, number][];
  songs: [string, number][];
  /** 票價加周邊,不分幣別直接相加 */
  spend: number;
};

export function summarize(shows: readonly Pick<Show, "date" | "artists" | "venue" | "city" | "price" | "setlist" | "merch">[]): Summary {
  return {
    shows: shows.length,
    artists: tally(shows.flatMap((s) => s.artists)),
    venues: tally(shows.map((s) => s.venue)),
    cities: tally(shows.map((s) => cityName(s.city))),
    years: tally(shows.map((s) => s.date.slice(0, 4))).sort((a, b) => a[0].localeCompare(b[0])),
    songs: tally(shows.flatMap((s) => songsOf(s.setlist))),
    spend: shows.reduce((sum, s) => sum + (s.price ?? 0) + merchOf(s.merch).reduce((m, x) => m + x.price, 0), 0),
  };
}

/** 月份表:最近的年在前,中間沒有紀錄的年也列出來;每年 12 格 */
export function calendarYears<T extends Dated>(shows: readonly T[]): { year: number; months: T[][] }[] {
  const first = shows[0];
  const last = shows[shows.length - 1];
  if (!first || !last) return [];
  const out: { year: number; months: T[][] }[] = [];
  for (let year = yearOf(last.date); year >= yearOf(first.date); year -= 1) {
    const months: T[][] = Array.from({ length: 12 }, () => []);
    for (const s of shows) if (yearOf(s.date) === year) (months[monthOf(s.date) - 1] as T[]).push(s);
    out.push({ year, months });
  }
  return out;
}
