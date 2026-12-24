import Link from "next/link";
import { COUNTRY_CODES, COUNTRY_LABEL, groupPlaces, presetCities, presetVenues } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { listPlaceRows } from "@/lib/places";
import { AddPlace } from "./AddPlace";
import { RemovePlace } from "./RemovePlace";
import { removePlaceAction } from "./actions";

export const metadata = { title: "常用場地｜現場回憶錄" };

export default async function PlacesPage() {
  const user = await requireUser();
  const rows = await listPlaceRows(user.id);
  const mine = groupPlaces(rows);
  return (
    <main id="main" tabIndex={-1}>
      <section className="sheet">
        <h1>常用場地</h1>
        <p className="small">從選單挑常去的城市和場館加進來，新增一場時就只會列出這幾個。選單裡沒有的，選「其他」自己填。刪掉這裡的項目不會動到已經記下的場次。</p>
        {COUNTRY_CODES.map((code) => {
          const cities = rows.filter((r) => r.country === code && r.venue === "");
          const cityChoices = presetCities(mine, code);
          return (
            <section key={code} className="place-country" aria-labelledby={`country-${code}`}>
              <h2 id={`country-${code}`}>{COUNTRY_LABEL[code]}</h2>
              {cities.length === 0 ? <p className="small">還沒有城市。</p> : null}
              {cities.map((city) => {
                const venues = rows.filter((r) => r.country === code && r.city === city.city && r.venue !== "");
                const venueChoices = presetVenues(mine, code, city.city);
                return (
                  <div key={city.id} className="place-city">
                    <div className="place-line">
                      <h3>{city.city}</h3>
                      <RemovePlace action={removePlaceAction.bind(null, city.id)} label={`刪除${city.city}${venues.length > 0 ? "和底下的場館" : ""}`}
                        confirmText={venues.length > 0 ? `要刪除「${city.city}」和底下的 ${venues.length} 個場館嗎？已經記下的場次不會受影響。` : undefined} />
                    </div>
                    {venues.length > 0 ? (
                      <ul className="place-venues">
                        {venues.map((v) => (
                          <li key={v.id} className="place-line">
                            <span>{v.venue}</span>
                            <RemovePlace action={removePlaceAction.bind(null, v.id)} label={`刪除${v.venue}`} />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <AddPlace country={code} city={city.city} label={`加${city.city}的場館`} choices={venueChoices} />
                  </div>
                );
              })}
              <AddPlace country={code} label={`加${COUNTRY_LABEL[code]}的城市`} choices={cityChoices} />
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
