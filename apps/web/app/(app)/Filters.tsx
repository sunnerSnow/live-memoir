"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Filters as FilterValues } from "@live-memoir/core";
import { memoirHref } from "./href";

type Options = { years: [string, number][]; artists: [string, number][]; cities: [string, number][] };

/**
 * 篩選盤。狀態放在網址上(可以分享、可以按上一頁),選單一改就換網址;
 * 這裡沒有自己的 state,畫面由伺服器依網址重畫。
 */
export function Filters({ view, value, options }: { view: string; value: FilterValues; options: Options }) {
  const router = useRouter();
  const pick = (key: keyof FilterValues) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    router.replace(memoirHref(view, { ...value, [key]: e.target.value }), { scroll: false });

  const select = (key: keyof FilterValues, label: string, items: [string, number][]) => (
    <select className={value[key] ? "pill on" : "pill"} aria-label={label} value={value[key]} onChange={pick(key)}>
      <option value="">{label}</option>
      {items.map(([v, count]) => (
        <option key={v} value={v}>{`${v}（${count}）`}</option>
      ))}
    </select>
  );

  return (
    <div className="tray">
      {select("year", "年份", options.years)}
      {select("artist", "藝人", options.artists)}
      {select("city", "城市", options.cities)}
      {value.year || value.artist || value.city ? (
        <Link className="reset" href={memoirHref(view, {})} scroll={false}>清除篩選</Link>
      ) : null}
    </div>
  );
}
