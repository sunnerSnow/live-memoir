import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TICKET_STATUS_LABEL, countryLabel, dotted, merchOf, photoPath, showCountry, songsOf } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { getShow } from "@/lib/shows";
import { Ticket } from "../../../_components/Ticket";
import { DeleteShow } from "./DeleteShow";
import { SaveTicket } from "./SaveTicket";

const NOTICES: Record<string, string> = {
  added: "已新增這一場。", saved: "已更新這一場。",
  nophoto: "這一場已經存好，但照片沒有傳上去。請按「編輯」再選一次照片。",
};

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** 分頁標題用演出名稱(沒有就用藝人)。一樣只查自己的場次;查不到就用預設標題,404 交給頁面本身 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await requireUser();
  const show = await getShow(user.id, (await params).id);
  return show ? { title: show.title || show.artists.join("、") } : {};
}

export default async function ShowPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const show = await getShow(user.id, id);
  if (!show) notFound();

  // hasOwn:網址上的字串不能查到物件原型上的東西(?done=constructor)
  const notice = typeof sp.done === "string" && Object.hasOwn(NOTICES, sp.done) ? NOTICES[sp.done] : undefined;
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
        <div className="row">
          <DeleteShow id={show.id} label={`${dotted(show.date)} ${artist}`} />
          <SaveTicket show={{ date: show.date, artists: show.artists, title: show.title, venue: show.venue, city: show.city, seat: show.seat, photo: photoPath(show) }} />
          <Link className="btn" href={`/shows/${show.id}/edit`}>編輯</Link>
          <Link className="btn solid" href="/memoir">回票根牆</Link>
        </div>
        </div>
      </article>
    </main>
  );
}
