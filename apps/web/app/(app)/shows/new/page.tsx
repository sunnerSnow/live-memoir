import Link from "next/link";
import { COUNTRY_UNSET } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { scanEnabled } from "@/lib/env";
import { listShows } from "@/lib/shows";
import { listPlaces } from "@/lib/places";
import { photosEnabled } from "@/lib/storage";
import { ShowForm } from "../ShowForm";
import { saveShow } from "../actions";
import { suggestionsFrom } from "../suggestions";

export const metadata = { title: "新增一場" };

export default async function NewShowPage() {
  const user = await requireUser();
  return (
    <main id="main" tabIndex={-1}>
      <ShowForm title="新增一場" action={saveShow.bind(null, null)} initial={{ country: COUNTRY_UNSET }} cancelHref="/memoir" suggestions={suggestionsFrom(await listShows(user.id))} places={await listPlaces(user.id)}
        photo={{ enabled: photosEnabled(), current: null }} canScan={scanEnabled()} />
      {scanEnabled() ? <p className="small batch-go">手邊有很多張票券？<Link className="linkish" href="/shows/batch">一次加很多張</Link></p> : null}
    </main>
  );
}
