import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dotted, photoPath } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { getShow } from "@/lib/shows";
import { DeleteShow } from "./DeleteShow";
import { SaveTicket } from "./SaveTicket";
import { ShowScreen } from "./ShowScreen";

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

  return (
    <ShowScreen
      show={show}
      notice={notice}
      actions={
        <>
          <DeleteShow id={show.id} label={`${dotted(show.date)} ${artist}`} />
          <SaveTicket show={{ date: show.date, artists: show.artists, title: show.title, venue: show.venue, city: show.city, seat: show.seat, photo: photoPath(show) }} />
          <Link className="btn" href={`/shows/${show.id}/edit`}>編輯</Link>
          <Link className="btn solid" href="/memoir">回票根牆</Link>
        </>
      }
    />
  );
}
