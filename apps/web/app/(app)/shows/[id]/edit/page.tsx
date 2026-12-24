import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { photoPath } from "@live-memoir/core";
import { scanEnabled } from "@/lib/env";
import { getShow, listShows } from "@/lib/shows";
import { listPlaces } from "@/lib/places";
import { photosEnabled } from "@/lib/storage";
import { ShowForm } from "../../ShowForm";
import { saveShow } from "../../actions";
import { suggestionsFrom } from "../../suggestions";

export const metadata = { title: "編輯這一場｜現場回憶錄" };

export default async function EditShowPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const show = await getShow(user.id, id);
  if (!show) notFound();

  const initial: Record<string, string> = {
    date: show.date, artists: show.artists.join("、"), title: show.title, venue: show.venue, city: show.city, country: show.country, seat: show.seat, note: show.note,
    doorTime: show.doorTime, startTime: show.startTime, price: show.price === null ? "" : String(show.price),
    setlist: show.setlist, merch: show.merch, status: show.status ?? "", saleDate: show.saleDate ?? "",
  };
  return (
    <main id="main" tabIndex={-1}>
      <ShowForm title="編輯這一場" action={saveShow.bind(null, show.id)} initial={initial} cancelHref={`/shows/${show.id}`} suggestions={suggestionsFrom(await listShows(user.id))} places={await listPlaces(user.id)}
        photo={{ enabled: photosEnabled(), current: photoPath(show) }} canScan={scanEnabled()} />
    </main>
  );
}
