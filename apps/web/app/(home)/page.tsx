import Link from "next/link";
import { todayIn } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { APP_TIME_ZONE } from "@/lib/env";
import { listShows } from "@/lib/shows";
import { Brand } from "../_components/Brand";
import { HomeScreen } from "./HomeScreen";

/** 首頁:自己去過的每一場是一顆星(畫面在 HomeScreen) */
export default async function HomePage() {
  const user = await requireUser();
  return (
    <HomeScreen
      shows={await listShows(user.id)}
      today={todayIn(APP_TIME_ZONE)}
      top={<><Brand /><Link className="linkish" href="/account">設定</Link></>}
      actions={(hasShows) =>
        // 還沒有任何場次也要有路去回憶錄(空的回憶錄會說下一步做什麼)
        hasShows ? (
          <>
            <Link className="btn solid" href="/memoir">打開回憶錄</Link>
            <Link className="btn" href="/shows/new">新增一場</Link>
          </>
        ) : (
          <>
            <Link className="btn solid" href="/shows/new">新增第一場</Link>
            <Link className="btn" href="/memoir">打開回憶錄</Link>
          </>
        )
      }
    />
  );
}
