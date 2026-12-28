import Link from "next/link";
import { importSummary, todayIn } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { APP_TIME_ZONE } from "@/lib/env";
import { listShows } from "@/lib/shows";
import { MemoirScreen } from "./MemoirScreen";

const NOTICES: Record<string, string> = {
  added: "已新增這一場。",
  deleted: "已刪除這一場。",
};

type Search = Promise<Record<string, string | string[] | undefined>>;

export const metadata = { title: "回憶錄" };

/** 自己的回憶錄(畫面在 MemoirScreen)。這裡管的是:是誰、他的場次、剛做完什麼的通知 */
export default async function MemoirPage({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const sp = await searchParams;
  const one = (key: string) => (typeof sp[key] === "string" ? (sp[key] as string) : "");
  // 網址上的數字是使用者可改的:只收小的非負整數,其他一律當 0
  const num = (key: string) => (/^\d{1,5}$/.test(one(key)) ? Number(one(key)) : 0);
  const imported = num("imported") > 0
    ? importSummary({ imported: num("imported"), duplicates: num("dup"), repeated: num("rep"), invalid: num("invalid"), overLimit: num("over") })
    : "";
  // hasOwn:網址上的字串不能查到物件原型上的東西(?done=constructor)
  const notice = Object.hasOwn(NOTICES, one("done")) ? NOTICES[one("done")] : imported;

  return (
    <MemoirScreen
      shows={await listShows(user.id)}
      today={todayIn(APP_TIME_ZONE)}
      query={sp}
      notice={notice}
      empty={
        <div className="empty-state">
          <p>這片夜空還沒有星星。<br />從你記得最清楚的那一場開始。</p>
          <Link className="btn solid" href="/shows/new">新增第一場</Link>
          <p className="small">有備份檔的話，到<Link className="linkish" href="/account">設定</Link>匯入。</p>
        </div>
      }
    />
  );
}
