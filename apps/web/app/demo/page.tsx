import Link from "next/link";
import { todayIn } from "@live-memoir/core";
import { demoShows } from "@/lib/demo";
import { APP_TIME_ZONE } from "@/lib/env";
import { HomeScreen } from "../(home)/HomeScreen";
import { Brand } from "../_components/Brand";

export const metadata = { title: "示範" };
// 「今天」每次請求都要重算:不然這一頁會在 build 時定格,已公布的場次過了日期也不會變成星星
export const dynamic = "force-dynamic";

/**
 * 示範的星空首頁。**這一頁和 `/demo` 底下的頁面不用登入**(鐵律 1 的例外,ADR-0009):
 * 它們不讀資料庫、不認得任何使用者,畫的是 `lib/demo.ts` 裡寫死的場次(真實的演出,虛構的座位與心得)。
 */
export default function DemoHomePage() {
  const today = todayIn(APP_TIME_ZONE);
  return (
    <HomeScreen
      shows={demoShows()}
      today={today}
      base="/demo"
      top={<><Brand /><Link className="linkish" href="/login">登入</Link></>}
      lede="這是一份示範的回憶錄：演出是真的辦過或已公布的場次，但不是任何人的紀錄。最早的一場在中心，越近的越外圈。點一顆星，看看那個晚上。"
      actions={() => (
        <>
          <Link className="btn solid" href="/demo/memoir">打開示範的回憶錄</Link>
          <Link className="btn" href="/login">登入</Link>
        </>
      )}
    />
  );
}
