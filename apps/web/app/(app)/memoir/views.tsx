import type { CSSProperties } from "react";
import Link from "next/link";
import {
  TICKET_STATUS_LABEL, calendarYears, dayOf, daysBetween, dotted, hash, initial, monthOf, summarize, type Show,
} from "@live-memoir/core";
import { ShowLink } from "../../_components/ShowLink";
import { Ticket, artistColors } from "../../_components/Ticket";
import { memoirHref } from "./href";

const stagger = (i: number, max = 24) => ({ "--i": Math.min(i, max) }) as CSSProperties;

/** 票根牆:最近的在最上面 */
export function Wall({ shows, base = "" }: { shows: readonly Show[]; base?: string }) {
  return (
    <ul className="grid">
      {[...shows].reverse().map((s, i) => (
        <li key={s.id} className="pop" style={stagger(i)}>
          <ShowLink className="card" href={`${base}/shows/${s.id}`} aria-label={`${dotted(s.date)} ${s.artists.join("、")} ${s.title}`}>
            <Ticket show={s} />
          </ShowLink>
        </li>
      ))}
    </ul>
  );
}

/** 月份:每年一排十二格,去過的月份放一顆藝人泡泡 */
export function Months({ shows, base = "" }: { shows: readonly Show[]; base?: string }) {
  let n = 0;
  return (
    <div className="cal">
      <div className="heads" aria-hidden="true">
        <span />
        <div className="months">
          {Array.from({ length: 12 }, (_, m) => <span key={m} className="mh">{m + 1} 月</span>)}
        </div>
      </div>
      {calendarYears(shows).map(({ year, months }) => (
        <section key={year} className="yr">
          <h2 className="yh">{year}</h2>
          {months.every((m) => m.length === 0) ? (
            <p className="quiet">這一年沒有紀錄</p>
          ) : (
            <div className="months">
              {months.map((here, m) => (
                <span key={m} className={`cell${here.length ? "" : " empty"}${here.length > 1 ? " many" : ""}`} data-m={`${m + 1} 月`}>
                  {here.map((s) => {
                    const artist = s.artists[0] ?? "";
                    return (
                      <Link key={s.id} className="bub pop" href={`${base}/shows/${s.id}`} style={{ ...artistColors(artist), ...stagger(n++, 30) }}
                        aria-label={`${artist} ${monthOf(s.date)} 月 ${dayOf(s.date)} 日`}>
                        {initial(artist)}
                      </Link>
                    );
                  })}
                </span>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function Rank({ title, rows, unit }: { title: string; rows: [string, number][]; unit: string }) {
  if (rows.length === 0) return null;
  return (
    <section className="block rank">
      <h2>{title}</h2>
      <ol>
        {rows.slice(0, 5).map(([name, count]) => (
          <li key={name}><span>{name}</span><b>{count} {unit}</b></li>
        ))}
      </ol>
    </section>
  );
}

export function Stats({ shows, base = "" }: { shows: readonly Show[]; base?: string }) {
  const s = summarize(shows);
  const tiles: [string, string][] = [
    [String(s.shows), "場現場"], [String(s.artists.length), "組藝人"], [String(s.venues.length), "個場館"], [String(s.cities.length), "個城市"],
  ];
  if (s.spend > 0) tiles.push([s.spend.toLocaleString("en-US"), "票價加周邊"]);
  const yearMax = Math.max(1, ...s.years.map((y) => y[1]));
  const artistMax = s.artists[0]?.[1] ?? 1;
  return (
    <>
      <div className="stats">
        {tiles.map(([value, label], i) => (
          <div key={label} className={label === "票價加周邊" ? "stat wide pop" : "stat pop"} style={{ ...artistColors(label), ...stagger(i) }}><b>{value}</b><span>{label}</span></div>
        ))}
      </div>
      <section className="block">
        <h2>每一年</h2>
        {s.years.map(([year, count]) => (
          <div key={year} className="yrow"><span>{year}</span><i style={{ width: `${Math.round((count / yearMax) * 100)}%` }} /><b>{count}</b></div>
        ))}
      </section>
      <div className="ranks">
        <Rank title="最常看的藝人" rows={s.artists} unit="場" />
        <Rank title="最常去的場館" rows={s.venues} unit="場" />
        <Rank title="聽過最多次的歌" rows={s.songs} unit="次" />
      </div>
      <section className="block">
        <h2>你看過的藝人</h2>
        <div className="crowd">
          {s.artists.map(([artist, count], i) => {
            const size = Math.round(96 + 130 * (count / artistMax));
            return (
              <Link key={artist} className="face pop" href={memoirHref("wall", { artist }, base)}
                style={{ ...artistColors(artist), ...stagger(i), width: size, height: size, fontSize: Math.round(size / 9), marginTop: hash(artist) % 40 }}>
                <span>{artist}</span><b>{count}</b>
              </Link>
            );
          })}
        </div>
        <p className="hint">點一位藝人，只看他們的場次。</p>
      </section>
    </>
  );
}

/** 計畫:還沒到的場次,倒數天數 */
export function Plan({ shows, today, base = "" }: { shows: readonly Show[]; today: string; base?: string }) {
  return (
    <ul className="plans">
      {shows.map((s) => {
        const saleIn = s.saleDate ? daysBetween(today, s.saleDate) : null;
        return (
          <li key={s.id} className="plan">
            <p className="cd"><b>{daysBetween(today, s.date)}</b>天後</p>
            <div>
              <ShowLink className="card" href={`${base}/shows/${s.id}`} aria-label={`${dotted(s.date)} ${s.artists.join("、")} ${s.title}`}><Ticket show={s} /></ShowLink>
              {s.status || s.saleDate ? (
                <p className="pmeta">
                  {s.status ? <span className="chip">{TICKET_STATUS_LABEL[s.status]}</span> : null}
                  {s.saleDate && saleIn !== null ? (
                    <span>
                      {monthOf(s.saleDate)} 月 {dayOf(s.saleDate)} 日開賣或抽選
                      {saleIn > 0 ? `，還有 ${saleIn} 天` : saleIn === 0 ? "，就是今天" : "，已經過了"}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
