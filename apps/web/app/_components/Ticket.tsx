import type { CSSProperties } from "react";
import { dayOf, headlineSize, initial, monthOf, photoPath, ticketColors, ticketHeadline, ticketVariant, yearOf, type Show } from "@live-memoir/core";

import { TicketPhoto } from "./TicketPhoto";

/** 把藝人的兩個顏色放進 CSS 變數(--a 主色、--b 配色) */
export function artistColors(name: string): CSSProperties {
  const c = ticketColors(name);
  return { "--a": c.a, "--b": c.b } as CSSProperties;
}

/**
 * 票根。票面上是演出名稱、場館、座位;藝人只留第一個字在左邊的色塊裡。
 * 有照片(`id` 和 `photoKey` 都有給)時,照片像一張貼上去的相片疊在色塊上:完整、原色、不加遮罩,色塊圖樣照舊露在四周。
 * 除了照片(`TicketPhoto`,載不到時要自己消失)以外沒有狀態,所以伺服器與瀏覽器都能用。外層要有 `container-type:inline-size`。
 */
export function Ticket({ show }: { show: Pick<Show, "date" | "artists" | "title" | "venue" | "city" | "seat"> & { id?: string; photoKey?: string | null } }) {
  const photo = show.id ? photoPath({ id: show.id, photoKey: show.photoKey ?? null }) : null;
  const artist = show.artists[0] ?? "";
  const headline = ticketHeadline(show);
  const size = headlineSize(headline);
  const where = show.venue || show.city;
  return (
    <span className="tk" style={artistColors(artist)}>
      <span className={`tk-art s${ticketVariant(artist, show.date)}`} aria-hidden="true">
        <b>{initial(artist)}</b>
        {photo ? <TicketPhoto key={photo} src={photo} /> : null}
      </span>
      <span className="tk-main">
        <span className={size === "normal" ? "tk-head" : `tk-head ${size}`}>{headline}</span>
        {where ? <span className="tk-where">{where}</span> : null}
        {show.seat ? <span className="tk-where">{show.seat}</span> : null}
      </span>
      <span className="tk-date">
        <i>{monthOf(show.date)} 月</i>
        <b>{dayOf(show.date)}</b>
        <i>{yearOf(show.date)}</i>
      </span>
    </span>
  );
}
