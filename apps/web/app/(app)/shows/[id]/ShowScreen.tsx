import type { ReactNode } from "react";
import { TICKET_STATUS_LABEL, countryLabel, dotted, merchOf, showCountry, songsOf, type Show } from "@live-memoir/core";
import { Ticket } from "../../../_components/Ticket";

type Props = {
  show: Show & { photoKey?: string | null };
  notice?: string;
  /** 最下面那排按鈕(自己的場次有刪除、編輯;示範只有存成圖片和回去) */
  actions: ReactNode;
};

/**
 * 單場頁的畫面:票根、資料、心得、歌單、周邊。只管畫,不查資料、不管是誰 ——
 * 自己的場次(`shows/[id]/page.tsx`)和示範(`demo/(inner)/shows/[id]/page.tsx`)各自把那一場交進來。
 */
export function ShowScreen({ show, notice, actions }: Props) {
  const artist = show.artists[0] ?? "";
  const rows = ([
    ["日期", dotted(show.date)], ["演出", show.title], ["場館", show.venue], ["城市", show.city], ["國家", countryLabel(showCountry(show))], ["座位", show.seat],
    ["開場", show.doorTime], ["開演", show.startTime], ["票價", show.price === null ? "" : show.price.toLocaleString("en-US")],
    ["票券", show.status ? TICKET_STATUS_LABEL[show.status] : ""],
  ] as const).filter(([, v]) => v !== "");
  const songs = songsOf(show.setlist);
  const merch = merchOf(show.merch);

  return (
    <main id="main" tabIndex={-1}>
      {notice ? <p className="notice" role="status">{notice}</p> : null}
      <article className="sheet show-sheet">
        {/* 票根自己一個容器:它裡面的字是照容器寬度算的。寬螢幕時票根在左邊跟著捲動,資料在右邊 */}
        <div className="show-ticket"><Ticket show={show} /></div>
        <div className="show-info">
        <h1>{show.artists.join("、")}</h1>
        <dl>
          {rows.map(([label, v]) => (
            <div key={label} style={{ display: "contents" }}><dt>{label}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        {show.note ? <p className="memo">{show.note}</p> : null}
        {songs.length > 0 ? (
          <>
            <h2>歌單</h2>
            <ol className="songs">
              {songs.map((song, i) => (
                <li key={i}>
                  <a href={`https://music.youtube.com/search?q=${encodeURIComponent(`${artist} ${song}`)}`} target="_blank" rel="noopener noreferrer">{song}</a>
                </li>
              ))}
            </ol>
            <p className="small">點歌名會到 YouTube Music 搜尋這首歌。</p>
          </>
        ) : null}
        {merch.length > 0 ? (
          <>
            <h2>周邊</h2>
            <ul className="merch">
              {merch.map((m, i) => (
                <li key={i}><span>{m.name}</span>{m.price ? <b>{m.price.toLocaleString("en-US")}</b> : null}</li>
              ))}
            </ul>
          </>
        ) : null}
        <div className="row">{actions}</div>
        </div>
      </article>
    </main>
  );
}
