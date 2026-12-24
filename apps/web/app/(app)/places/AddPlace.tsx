"use client";

import { startTransition, useActionState, useState, useSyncExternalStore, type FormEvent } from "react";
import { PLACE_CITY_MAX_LENGTH, PLACE_OTHER, PLACE_VENUE_MAX_LENGTH } from "@live-memoir/core";
import { addPlaceAction, type PlaceFormState } from "./actions";

const empty: PlaceFormState = {};
const noSubscription = () => () => {};

type Props = {
  country: string;
  /** 有給 = 在這個城市底下加場館;沒給 = 加城市 */
  city?: string;
  label: string;
  /** 內建清單裡還沒加的(可以直接挑的);空的就只有輸入框 */
  choices: readonly string[];
};

/**
 * 加一個城市或在某個城市底下加一個場館:從內建清單挑,清單沒有的選「其他（自己填）」用打的。
 * 內建清單挑完了(或那個城市內建沒有場館)就直接是輸入框。
 *
 * 選單選到哪裡、輸入框打了什麼都是 state。送出用 `onSubmit` 自己呼叫 action,不用 `<form action>`:
 * 後者送出後會把表單重設,沒加成功(名稱太長、清單滿了)時打的字就不見了。加成功才在同一個動作裡清空。沒有 Effect。
 *
 * 頁面程式載好之前整組先停用(`ready`,和 ShowForm 的儲存按鈕同一個做法):
 * 那時選「其他」不會出現輸入框,按加入會把選單的值原樣送出去。
 */
export function AddPlace({ country, city, label, choices }: Props) {
  const [picked, setPicked] = useState("");
  const [typed, setTyped] = useState("");
  const [state, formAction, pending] = useActionState(async (prev: PlaceFormState, formData: FormData) => {
    const next = await addPlaceAction(prev, formData);
    if (!next.error) {
      setPicked("");
      setTyped("");
    }
    return next;
  }, empty);
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const venue = city !== undefined;
  const field = venue ? "venue" : "city";
  const pick = choices.length > 0;
  const typing = !pick || picked === PLACE_OTHER;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  };
  return (
    <form className={pick ? "place-add pick" : "place-add"} method="post" onSubmit={submit}>
      <input type="hidden" name="country" value={country} />
      <input type="hidden" name="kind" value={field} />
      {venue ? <input type="hidden" name="city" value={city} /> : null}
      {pick ? (
        <select className="field" aria-label={label} value={picked} onChange={(e) => setPicked(e.target.value)} name={typing ? undefined : field} required disabled={!ready}>
          <option value="">{label}</option>
          {choices.map((c) => <option key={c} value={c}>{c}</option>)}
          <option value={PLACE_OTHER}>其他（自己填）</option>
        </select>
      ) : null}
      {typing ? (
        <input className="field" name={field} aria-label={pick ? `${label}：自己填名稱` : label} placeholder={pick ? (venue ? "場館名稱" : "城市名稱") : label}
          value={typed} onChange={(e) => setTyped(e.target.value)} required autoComplete="off" disabled={!ready}
          maxLength={venue ? PLACE_VENUE_MAX_LENGTH : PLACE_CITY_MAX_LENGTH} aria-invalid={state.error ? true : undefined} />
      ) : null}
      <button className="btn" disabled={pending || !ready}>{pending ? "加入中…" : "加入"}</button>
      {state.error ? <span className="err" role="alert">{state.error}</span> : null}
    </form>
  );
}
