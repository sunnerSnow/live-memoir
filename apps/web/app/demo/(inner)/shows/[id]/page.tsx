import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { demoShow } from "@/lib/demo";
import { ShowScreen } from "../../../../(app)/shows/[id]/ShowScreen";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const show = demoShow((await params).id);
  return show ? { title: `${show.title || show.artists.join("、")}（示範）` } : {};
}

/** 示範的單場頁:只能看,沒有編輯、刪除,也沒有「存成圖片」(存下來的圖帶不走「這是示範」的說明,轉傳後會像真的紀錄)。網址上的 id 只拿來在寫死的清單裡找,找不到就是 404。不用登入(見 demo/page.tsx) */
export default async function DemoShowPage({ params }: Props) {
  const show = demoShow((await params).id);
  if (!show) notFound();
  return (
    <ShowScreen
      show={show}
      actions={<Link className="btn solid" href="/demo/memoir">回票根牆</Link>}
    />
  );
}
