import Link from "next/link";
import { COUNTRY_CODES, COUNTRY_LABEL } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { listPlaceRows } from "@/lib/places";
import { AddPlace } from "./AddPlace";
import { removePlaceAction } from "./actions";

export const metadata = { title: "常用場地｜現場回憶錄" };

export default async function PlacesPage() {
  const user = await requireUser();
  const rows = await listPlaceRows(user.id);
  return (
    <main id="main" tabIndex={-1}>
      <section className="sheet">
        <h1>常用場地</h1>
        <p className="small">把常去的城市和場館加進來，新增一場時就可以直接用選的。這裡沒有的，新增時一樣可以自己填。刪掉這裡的項目不會動到已經記下的場次。</p>
        {COUNTRY_CODES.map((code) => {
          const cities = rows.filter((r) => r.country === code && r.venue === "");
          return (
            <section key={code} className="place-country" aria-labelledby={`country-${code}`}>
              <h2 id={`country-${code}`}>{COUNTRY_LABEL[code]}</h2>
              {cities.length === 0 ? <p className="small">還沒有城市。</p> : null}
              {cities.map((city) => {
                const venues = rows.filter((r) => r.country === code && r.city === city.city && r.venue !== "");
                return (
                  <div key={city.id} className="place-city">
                    <div className="place-line">
                      <h3>{city.city}</h3>
                      <form action={removePlaceAction.bind(null, city.id)}>
                        <button className="btn danger" aria-label={`刪除${city.city}${venues.length > 0 ? "和底下的場館" : ""}`}>刪除</button>
                      </form>
                    </div>
                    {venues.length > 0 ? (
                      <ul className="place-venues">
                        {venues.map((v) => (
                          <li key={v.id} className="place-line">
                            <span>{v.venue}</span>
                            <form action={removePlaceAction.bind(null, v.id)}>
                              <button className="btn danger" aria-label={`刪除${v.venue}`}>刪除</button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <AddPlace country={code} city={city.city} label={`加${city.city}的場館`} />
                  </div>
                );
              })}
              <AddPlace country={code} label={`加${COUNTRY_LABEL[code]}的城市`} />
            </section>
          );
        })}
        <div className="row">
          <Link className="btn" href="/memoir">回回憶錄</Link>
          <Link className="btn solid" href="/shows/new">新增一場</Link>
        </div>
      </section>
    </main>
  );
}
