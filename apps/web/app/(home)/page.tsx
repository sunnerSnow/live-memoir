import Link from "next/link";
import { dotted, hue, splitByToday, starLayout, starStagger, starZoomLevels, ticketHeadline, todayIn } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { APP_TIME_ZONE } from "@/lib/env";
import { listShows } from "@/lib/shows";
import { Brand } from "../_components/Brand";
import { Galaxy, type Star } from "./Galaxy";
import { GalaxyDust } from "./GalaxyDust";

/** 首頁:每一場去過的演出是一顆星,最早的在中心,越近的越外圈 */
export default async function HomePage() {
  const user = await requireUser();
  const { past, upcoming } = splitByToday(await listShows(user.id), todayIn(APP_TIME_ZONE));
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
      <header className="home-top"><Brand /><Link className="linkish" href="/account">設定</Link></header>
      {stars.length > 0 ? <Galaxy stars={stars} stagger={starStagger(stars.length)} zooms={starZoomLevels(stars.length)} /> : null}
      <main className="hero" id="main" tabIndex={-1}>
        <h1>每一場，<br />都是一顆星。</h1>
        <p className="lede">
          {stars.length > 0
            ? `你去過的 ${stars.length} 場現場都在這裡。最早的一場在中心，越近的越外圈。點一顆星，回到那個晚上。`
            : upcoming.length > 0
              ? `這片星空還是空的。你計畫中的 ${upcoming.length} 場到了那一天，就會亮起來。`
              : "這片星空還是空的。記下第一場，它就會亮起第一顆星。"}
        </p>
        <div className="hero-go">
          {/* 還沒有任何場次也要有路去回憶錄(空的回憶錄會說下一步做什麼) */}
          {stars.length > 0 || upcoming.length > 0 ? (
            <>
              <Link className="btn solid" href="/memoir">打開回憶錄</Link>
              <Link className="btn" href="/shows/new">新增一場</Link>
            </>
          ) : (
            <>
              <Link className="btn solid" href="/shows/new">新增第一場</Link>
              <Link className="btn" href="/memoir">打開回憶錄</Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
