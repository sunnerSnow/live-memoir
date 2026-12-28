import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { scanEnabled } from "@/lib/env";
import { scanLimit, scansLeftFor } from "@/lib/scanUsage";
import { photosEnabled } from "@/lib/storage";
import { BatchForm } from "./BatchForm";

export const metadata = { title: "一次加很多張票券" };

/** 一次選很多張票券照片,逐張辨識成一份清單,核對後一次存成多場(ADR-0010) */
export default async function BatchPage() {
  const user = await requireUser();
  if (!scanEnabled()) {
    return (
      <main id="main" tabIndex={-1}>
        <div className="sheet">
          <h1>一次加很多張票券</h1>
          <p>這裡沒有開放票券辨識，請一場一場新增。</p>
          <div className="row"><Link className="btn solid" href="/shows/new">新增一場</Link></div>
        </div>
      </main>
    );
  }
  return (
    <main id="main" tabIndex={-1}>
      <BatchForm key={user.id} left={await scansLeftFor(user.id)} limit={scanLimit()} keepPhotos={photosEnabled()} owner={user.id} />
    </main>
  );
}
