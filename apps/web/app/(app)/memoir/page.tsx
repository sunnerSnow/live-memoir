import Link from "next/link";
import { applyFilters, cityName, filterOptions, isCountryCode, importSummary, mapPlan, splitByToday, todayIn, type Filters as FilterValues } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { APP_TIME_ZONE } from "@/lib/env";
import { listShows } from "@/lib/shows";
import { logout } from "../../login/actions";
import { Filters } from "./Filters";
import { memoirHref } from "./href";
import { ImportBackup } from "./ImportBackup";
import { MapView } from "./MapView";
import { Months, Plan, Stats, Wall } from "./views";

const VIEWS = [["wall", "票根牆"], ["map", "地圖"], ["time", "月份"], ["stats", "統計"], ["plan", "計畫"]] as const;
type View = (typeof VIEWS)[number][0];

const NOTICES: Record<string, string> = {
  added: "已新增這一場。",
  deleted: "已刪除這一場。",
};

type Search = Promise<Record<string, string | string[] | undefined>>;

export const metadata = { title: "回憶錄" };

export default async function MemoirPage({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const sp = await searchParams;
  const one = (key: string) => (typeof sp[key] === "string" ? (sp[key] as string) : "");

  const view: View = VIEWS.some(([v]) => v === one("v")) ? (one("v") as View) : "wall";
  const filters: FilterValues = { year: one("year"), artist: one("artist"), city: cityName(one("city")), country: isCountryCode(one("country")) ? one("country") : "" };
  // 網址上的數字是使用者可改的:只收小的非負整數,其他一律當 0
  const num = (key: string) => (/^\d{1,5}$/.test(one(key)) ? Number(one(key)) : 0);
  const imported = num("imported") > 0
    ? importSummary({ imported: num("imported"), duplicates: num("dup"), repeated: num("rep"), invalid: num("invalid"), overLimit: num("over") })
    : "";
  // hasOwn:網址上的字串不能查到物件原型上的東西(?done=constructor)
  const notice = Object.hasOwn(NOTICES, one("done")) ? NOTICES[one("done")] : imported;

  const all = await listShows(user.id);
  const today = todayIn(APP_TIME_ZONE);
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
      {view !== "plan" && past.length > 0 ? <Filters view={view} value={filters} options={filterOptions(past)} /> : null}
      {notice ? <p className="notice" role="status">{notice}</p> : null}

      <div className="status">
        <h1 className="count">{count}</h1>
        <nav className="seg" aria-label="檢視方式">
          {VIEWS.map(([v, label]) => (
            <Link key={v} href={memoirHref(v, filters)} aria-current={v === view ? "page" : undefined} scroll={false}>{label}</Link>
          ))}
        </nav>
      </div>

      <main id="main" tabIndex={-1}>
        {view === "plan" ? (
          upcoming.length > 0 ? <Plan shows={upcoming} today={today} /> : (
            <p className="empty-state">還沒有計畫中的場次。<br />新增一場時把日期填在未來，它就會在這裡倒數。</p>
          )
        ) : all.length === 0 ? (
          <div className="empty-state">
            <p>這片夜空還沒有星星。<br />從你記得最清楚的那一場開始。</p>
            <Link className="btn solid" href="/shows/new">新增第一場</Link>
          </div>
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
                hrefs={Object.fromEntries(plan.cities.map((c) => [c.name, memoirHref("map", { ...filters, city: c.name })]))}
              />
            ) : null}
            <p className="hint left">
              {plan.cities.length > 0 ? "點一個城市，只看那裡的場次。" : "這些場次沒有可以放上地圖的城市。在場次裡填上城市（例如 台北、東京），它就會出現在這裡。"}
              {plan.lost.length > 0 ? ` 還放不上地圖的城市：${plan.lost.join("、")}。` : ""}
            </p>
            <Wall shows={shown} />
          </>
        ) : view === "time" ? <Months shows={shown} />
          : view === "stats" ? <Stats shows={shown} />
          : <Wall shows={shown} />}
      </main>

      <footer className="foot">
        <p>票根是依藝人名字自動畫出來的紀念圖，不是官方視覺，也不是入場憑證。</p>
        <div className="tools">
          <span>{user.name} 已登入</span>
          {all.length > 0 ? <a className="linkish" href="/backup" download>匯出備份</a> : null}
          <ImportBackup />
          <Link className="linkish" href="/places">常用場地</Link>
          <Link className="linkish" href="/account">改密碼</Link>
          <form action={logout}><button className="linkish">登出</button></form>
        </div>
      </footer>
    </>
  );
}
