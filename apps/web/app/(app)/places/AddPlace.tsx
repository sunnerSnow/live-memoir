"use client";

import { useActionState } from "react";
import { PLACE_CITY_MAX_LENGTH, PLACE_VENUE_MAX_LENGTH } from "@live-memoir/core";
import { addPlaceAction, type PlaceFormState } from "./actions";

const empty: PlaceFormState = {};

/**
 * 加一個城市(沒給 `city`)或在某個城市底下加一個場館(有給 `city`)。
 * 用 `<form action>`:加完後 React 會把輸入框清空,正好可以接著加下一個。
 */
export function AddPlace({ country, city, label }: { country: string; city?: string; label: string }) {
  const [state, action, pending] = useActionState(addPlaceAction, empty);
  const venue = city !== undefined;
  return (
    <form className="place-add" action={action}>
      <input type="hidden" name="country" value={country} />
      <input type="hidden" name="kind" value={venue ? "venue" : "city"} />
      {venue ? <input type="hidden" name="city" value={city} /> : null}
      <input className="field" name={venue ? "venue" : "city"} aria-label={label} placeholder={label} required autoComplete="off"
        maxLength={venue ? PLACE_VENUE_MAX_LENGTH : PLACE_CITY_MAX_LENGTH} aria-invalid={state.error ? true : undefined} />
      <button className="btn" disabled={pending}>{pending ? "加入中…" : "加入"}</button>
      {state.error ? <span className="err" role="alert">{state.error}</span> : null}
    </form>
  );
}
