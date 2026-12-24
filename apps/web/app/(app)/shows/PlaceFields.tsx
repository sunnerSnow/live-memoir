"use client";

import { useState } from "react";
import {
  COUNTRY_CODES, COUNTRY_LABEL, COUNTRY_UNSET, PLACE_OTHER,
  placeCities, placeCountryValue, placeStart, placeValues, placeVenues, placeWithCity, placeWithCountry, type Places,
} from "@live-memoir/core";

type Props = {
  /** 現有的值(編輯、辨識填入、或驗證沒過時伺服器帶回來的) */
  initial: { country: string; city: string; venue: string };
  errors: { country?: string; city?: string; venue?: string };
  /** 這個使用者的常用場地(在「常用場地」頁增減) */
  places: Places;
};

/**
 * 國家 → 城市 → 場館三層下拉選單。城市和場館的選項是使用者自己的常用場地:選了國家,城市只列那個國家的;
 * 選了城市,場館只列那個城市的。清單以外的選「其他（自己填）」會出現輸入框;
 * 國家選「其他」或還沒選、或那一層還沒有常用項目時,直接用打的。
 *
 * 三個選單互相牽動,所以這裡有 state(表單其他欄位沒有)。狀態怎麼轉換(換國家、換城市時哪些字留著)
 * 都是 core 的純函式(`placeStart`、`placeWithCountry`、`placeWithCity`),這裡只負責顯示。
 * 送出去的仍是 `country`、`city`、`venue` 三個欄位,城市和場館由隱藏欄位帶出 `placeValues` 算好的值。沒有 Effect。
 */
export function PlaceFields({ initial, errors, places }: Props) {
  const [place, setPlace] = useState(() => placeStart(initial, places));
  const { country, unset, city, cityText, venue, venueText } = place;
  const cities = placeCities(place, places);
  const venues = placeVenues(place, places);
  const out = placeValues(place, places);

  const invalid = (name: "country" | "city" | "venue") =>
    errors[name] ? ({ "aria-invalid": true, "aria-describedby": `err-${name}` } as const) : {};
  const Err = ({ name }: { name: "country" | "city" | "venue" }) =>
    errors[name] ? <span className="err" id={`err-${name}`}>{errors[name]}</span> : null;
  const cityInput = (placeholder: string, label?: string) => (
    <input className="field" list="dl-cities" placeholder={placeholder} aria-label={label} value={cityText} autoComplete="off" maxLength={200}
      onChange={(e) => setPlace({ ...place, cityText: e.target.value })} {...invalid("city")} />
  );
  const venueInput = (placeholder: string, label?: string) => (
    <input className="field" list="dl-venues" placeholder={placeholder} aria-label={label} value={venueText} autoComplete="off" maxLength={200}
      onChange={(e) => setPlace({ ...place, venueText: e.target.value })} {...invalid("venue")} />
  );

  return (
    <>
      <label>國家
        <select className="field" name="country" value={placeCountryValue(place)} onChange={(e) => setPlace(placeWithCountry(place, e.target.value, places))} {...invalid("country")}>
          {/* 「請選國家」只在還沒選的時候出現,選過就不能選回來。不能加 disabled:被停用的選項不會跟著表單送出,伺服器就分不出「還沒選」和「其他」 */}
          {unset ? <option value={COUNTRY_UNSET}>請選國家</option> : null}
          {COUNTRY_CODES.map((code) => <option key={code} value={code}>{COUNTRY_LABEL[code]}</option>)}
          <option value="">其他（城市和場館自己填）</option>
        </select>
        <Err name="country" />
      </label>

      <label>城市
        {cities ? (
          <select className="field" value={city} onChange={(e) => setPlace(placeWithCity(place, e.target.value, places))} {...(city === PLACE_OTHER ? {} : invalid("city"))}>
            <option value="">還沒選</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={PLACE_OTHER}>其他（自己填）</option>
          </select>
        ) : null}
        {!cities ? cityInput(country === "" && !unset ? "例如 香港、曼谷" : "例如 台北、東京") : city === PLACE_OTHER ? cityInput("城市名稱", "城市名稱") : null}
        <Err name="city" />
      </label>

      <label>場館
        {venues ? (
          <select className="field" value={venue} onChange={(e) => setPlace({ ...place, venue: e.target.value })} {...(venue === PLACE_OTHER ? {} : invalid("venue"))}>
            <option value="">不填</option>
            {venues.map((v) => <option key={v} value={v}>{v}</option>)}
            <option value={PLACE_OTHER}>其他（自己填）</option>
          </select>
        ) : null}
        {!venues ? venueInput("可以不填") : venue === PLACE_OTHER ? venueInput("場館名稱", "場館名稱") : null}
        <Err name="venue" />
      </label>

      {/* 這裡刻意不放連結:點了會離開頁面,填到一半的內容和選好的照片都會不見 */}
      <p className="small">城市和場館的選項，可以到回憶錄頁最下面的「常用場地」增減。</p>

      <input type="hidden" name="city" value={out.city} />
      <input type="hidden" name="venue" value={out.venue} />
    </>
  );
}
