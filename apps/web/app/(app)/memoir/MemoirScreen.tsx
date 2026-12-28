import type { ReactNode } from "react";
import Link from "next/link";
import { applyFilters, cityName, filterOptions, isCountryCode, mapPlan, splitByToday, type Filters as FilterValues, type Show } from "@live-memoir/core";
import { Filters } from "./Filters";
import { memoirHref } from "./href";
import { MapView } from "./MapView";
import { Months, Plan, Stats, Wall } from "./views";

const VIEWS = [["wall", "票根牆"], ["map", "地圖"], ["time", "月份"], ["stats", "統計"], ["plan", "計畫"]] as const;
type View = (typeof VIEWS)[number][0];

type Props = {
  shows: readonly Show[];
  today: string;
  /** 網址上的參數(檢視方式、篩選)。是使用者輸入,這裡只收認得的值 */
  query: Record<string, string | string[] | undefined>;
  /** 連結前面那一段:自己的回憶錄是空字串,示範是 `/demo` */
  base?: string;
  notice?: string;
  /** 一場都沒有時要畫什麼 */
  empty?: ReactNode;
  /** 「計畫」沒有場次時的說明;不給就是「新增一場時把日期填在未來…」 */
  planEmpty?: ReactNode;
};

/**
 * 回憶錄的畫面:篩選盤、五種檢視、頁尾。只管畫,不查資料、不管是誰 ——
 * 自己的回憶錄(`memoir/page.tsx`)和示範(`demo/(inner)/memoir/page.tsx`)各自把場次交進來。
 */
export function MemoirScreen({ shows: all, today, query, base = "", notice, empty = null, planEmpty }: Props) {
  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const view: View = VIEWS.some(([v]) => v === one("v")) ? (one("v") as View) : "wall";
  const filters: FilterValues = { year: one("year"), artist: one("artist"), city: cityName(one("city")), country: isCountryCode(one("country")) ? one("country") : "" };

  const { past, upcoming } = splitByToday(all, today);
  const shown = applyFilters(past, filters);

  // 地圖只在地圖分頁才算
  const plan = view === "map" ? mapPlan(shown) : null;

  const count =
    view === "plan" ? `計畫中 ${upcoming.length} 場`
    : shown.length === past.length ? `共 ${past.length} 場`
    : `${past.length} 場中的 ${shown.length} 場`;

  return (
    <>
      {view !== "plan" && past.length > 0 ? <Filters view={view} value={filters} options={filterOptions(past)} base={base} /> : null}
      {notice ? <p className="notice" role="status">{notice}</p> : null}

      <div className="status">
        <h1 className="count">{count}</h1>
        <nav className="seg" aria-label="檢視方式">
          {VIEWS.map(([v, label]) => (
            <Link key={v} href={memoirHref(v, filters, base)} aria-current={v === view ? "page" : undefined} scroll={false}>{label}</Link>
          ))}
        </nav>
      </div>

      <main id="main" tabIndex={-1}>
        {view === "plan" ? (
          upcoming.length > 0 ? <Plan shows={upcoming} today={today} base={base} /> : (
            planEmpty ?? <p className="empty-state">還沒有計畫中的場次。<br />新增一場時把日期填在未來，它就會在這裡倒數。</p>
          )
        ) : all.length === 0 ? (
          empty
        ) : past.length === 0 ? (
          <p className="empty-state">你的場次都還沒到。<br />到「計畫」看倒數。</p>
        ) : shown.length === 0 ? (
          <p className="empty-state">這個條件下沒有場次。<br />按「清除篩選」看全部。</p>
        ) : view === "map" && plan ? (
          <>
            {plan.cities.length > 0 ? (
              <MapView
                cities={plan.cities}
                steps={plan.steps}
                hrefs={Object.fromEntries(plan.cities.map((c) => [c.name, memoirHref("map", { ...filters, city: c.name }, base)]))}
              />
            ) : null}
            <p className="hint left">
              {plan.cities.length > 0 ? "點一個城市，只看那裡的場次。" : "這些場次沒有可以放上地圖的城市。在場次裡填上城市（例如 台北、東京），它就會出現在這裡。"}
              {plan.lost.length > 0 ? ` 還放不上地圖的城市：${plan.lost.join("、")}。` : ""}
            </p>
            <Wall shows={shown} base={base} />
          </>
        ) : view === "time" ? <Months shows={shown} base={base} />
          : view === "stats" ? <Stats shows={shown} base={base} />
          : <Wall shows={shown} base={base} />}
      </main>

      <footer className="foot">
        <p>票根是依藝人名字自動畫出來的紀念圖，不是官方視覺，也不是入場憑證。</p>
      </footer>
    </>
  );
}
