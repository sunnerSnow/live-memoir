import { todayIn } from "@live-memoir/core";
import { demoShows } from "@/lib/demo";
import { APP_TIME_ZONE } from "@/lib/env";
import { MemoirScreen } from "../../../(app)/memoir/MemoirScreen";

export const metadata = { title: "示範的回憶錄" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** 示範的回憶錄:和自己的回憶錄同一個畫面,場次來自 lib/demo.ts。不用登入(見 demo/page.tsx) */
export default async function DemoMemoirPage({ searchParams }: { searchParams: Search }) {
  const today = todayIn(APP_TIME_ZONE);
  return (
    <MemoirScreen
      shows={demoShows()}
      today={today}
      query={await searchParams}
      base="/demo"
      planEmpty={<p className="empty-state">示範裡目前沒有還沒到的場次。<br />在自己的回憶錄裡，日期在未來的場次會在這裡倒數。</p>}
    />
  );
}
