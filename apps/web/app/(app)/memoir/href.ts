import type { Filters as FilterValues } from "@live-memoir/core";

/** 回憶錄的網址:只放有值的參數,所以乾淨的狀態就是 `/memoir` */
export function memoirHref(view: string, f: Partial<FilterValues>): string {
  const q = new URLSearchParams();
  if (view && view !== "wall") q.set("v", view);
  if (f.year) q.set("year", f.year);
  if (f.artist) q.set("artist", f.artist);
  if (f.city) q.set("city", f.city);
  if (f.country) q.set("country", f.country);
  const text = q.toString();
  return text ? `/memoir?${text}` : "/memoir";
}
