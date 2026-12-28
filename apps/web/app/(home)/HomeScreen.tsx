import type { ReactNode } from "react";
import { dotted, hue, splitByToday, starLayout, starStagger, starZoomLevels, ticketHeadline, type Show } from "@live-memoir/core";
import { Galaxy, type Star } from "./Galaxy";
import { GalaxyDust } from "./GalaxyDust";

type Props = {
  shows: readonly Show[];
  today: string;
  /** 連結前面那一段:自己的首頁是空字串,示範是 `/demo` */
  base?: string;
  /** 左上角:標誌和旁邊的連結 */
  top: ReactNode;
  /** 標題下面那段話;沒給就依場次數量寫 */
  lede?: string;
  /** 下方的按鈕。拿到「有沒有任何場次」,因為空的時候主要的按鈕不一樣 */
  actions: (hasShows: boolean) => ReactNode;
};

/**
 * 星空首頁的畫面:每一場去過的演出是一顆星,最早的在中心,越近的越外圈。
 * 只管畫,不查資料、不管是誰:自己的首頁(`(home)/page.tsx`)和示範(`demo/page.tsx`)各自把場次交進來。
 */
export function HomeScreen({ shows, today, base = "", top, lede, actions }: Props) {
  const { past, upcoming } = splitByToday(shows, today);
  const layout = starLayout(past.length);
  const stars: Star[] = past.map((s, i) => ({
    id: s.id,
    when: dotted(s.date),
    year: s.date.slice(0, 4),
    name: ticketHeadline(s),
    detail: s.title ? s.artists.join("、") : s.venue,
    // 和票根同一套顏色:同一位藝人的星星與票根是同一個色相
    color: `hsl(${hue(s.artists[0] ?? "")} 95% 78%)`,
    x: layout[i]?.x ?? 0,
    y: layout[i]?.y ?? 0,
  }));

  return (
    <div className="home">
      <GalaxyDust />
      <header className="home-top">{top}</header>
      {stars.length > 0 ? <Galaxy stars={stars} stagger={starStagger(stars.length)} zooms={starZoomLevels(stars.length)} base={base} /> : null}
      <main className="hero" id="main" tabIndex={-1}>
        <h1>每一場，<br />都是一顆星。</h1>
        <p className="lede">
          {lede ?? (stars.length > 0
            ? `你去過的 ${stars.length} 場現場都在這裡。最早的一場在中心，越近的越外圈。點一顆星，回到那個晚上。`
            : upcoming.length > 0
              ? `這片星空還是空的。你計畫中的 ${upcoming.length} 場到了那一天，就會亮起來。`
              : "這片星空還是空的。記下第一場，它就會亮起第一顆星。")}
        </p>
        <div className="hero-go">{actions(stars.length > 0 || upcoming.length > 0)}</div>
      </main>
    </div>
  );
}
