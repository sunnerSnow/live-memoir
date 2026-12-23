import { todayIn, writeBackup } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { APP_TIME_ZONE } from "@/lib/env";
import { listShows } from "@/lib/shows";

/** 下載自己的所有場次(JSON)。可以用「匯入備份」放回來。 */
export async function GET() {
  const user = await requireUser();
  const body = JSON.stringify(writeBackup(await listShows(user.id)), null, 2);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="live-memoir-backup-${todayIn(APP_TIME_ZONE)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
