import { requireUser } from "@/lib/auth";
import { scanEnabled } from "@/lib/env";
import { listShows } from "@/lib/shows";
import { photosEnabled } from "@/lib/storage";
import { ShowForm } from "../ShowForm";
import { saveShow } from "../actions";
import { suggestionsFrom } from "../suggestions";

export const metadata = { title: "新增一場｜現場回憶錄" };

export default async function NewShowPage() {
  const user = await requireUser();
  return (
    <main id="main" tabIndex={-1}>
      <ShowForm title="新增一場" action={saveShow.bind(null, null)} initial={{}} cancelHref="/memoir" suggestions={suggestionsFrom(await listShows(user.id))}
        photo={{ enabled: photosEnabled(), current: null }} canScan={scanEnabled()} />
    </main>
  );
}
