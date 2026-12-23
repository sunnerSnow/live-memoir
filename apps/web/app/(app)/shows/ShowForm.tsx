"use client";

import Link from "next/link";
import { useActionState } from "react";
import { TICKET_STATUSES, TICKET_STATUS_LABEL, type ShowField } from "@live-memoir/core";
import type { ShowFormState } from "./actions";

type Props = {
  title: string;
  action: (prev: ShowFormState, formData: FormData) => Promise<ShowFormState>;
  /** 編輯時的現有值;鍵名與表單欄位相同 */
  initial: Record<string, string>;
  cancelHref: string;
  suggestions: { artists: string[]; venues: string[]; cities: string[] };
};

const empty: ShowFormState = {};

/**
 * 新增/編輯一場的表單。欄位不受控:值由瀏覽器管,送出後由 server action 驗證;
 * 驗證沒過時 action 把填過的值帶回來當 defaultValue,所以不用任何 state 也不會被清空。
 */
export function ShowForm({ title, action, initial, cancelHref, suggestions }: Props) {
  const [state, formAction, pending] = useActionState(action, empty);
  const value = (name: string) => state.values?.[name] ?? initial[name] ?? "";
  const error = (name: ShowField) => state.errors?.[name];
  const describe = (name: ShowField) => (error(name) ? { "aria-invalid": true, "aria-describedby": `err-${name}` } as const : {});
  const Err = ({ name }: { name: ShowField }) => (error(name) ? <span className="err" id={`err-${name}`}>{error(name)}</span> : null);
  const has = (...names: string[]) => names.some((n) => value(n) !== "");
  const list = (id: string, items: string[]) => (
    <datalist id={id}>{items.map((v) => <option key={v} value={v} />)}</datalist>
  );

  return (
    <form className="sheet form" action={formAction}>
      <h1>{title}</h1>
      {state.message ? <p className="notice" role="alert">{state.message}</p> : null}

      <label>日期（必填）
        <input className="field" type="date" name="date" defaultValue={value("date")} required {...describe("date")} />
        <Err name="date" />
      </label>
      <label>藝人（必填）
        <input className="field" name="artists" list="dl-artists" placeholder="多組用頓號分開" defaultValue={value("artists")} required autoComplete="off" {...describe("artists")} />
        <Err name="artists" />
      </label>
      <label>演出名稱
        <input className="field" name="title" placeholder="可以不填" defaultValue={value("title")} autoComplete="off" {...describe("title")} />
        <Err name="title" />
      </label>
      <label>場館
        <input className="field" name="venue" list="dl-venues" placeholder="可以不填" defaultValue={value("venue")} autoComplete="off" {...describe("venue")} />
        <Err name="venue" />
      </label>
      <label>城市
        <input className="field" name="city" list="dl-cities" placeholder="例如 台北、東京" defaultValue={value("city")} autoComplete="off" {...describe("city")} />
        <Err name="city" />
      </label>
      <label>座位
        <input className="field" name="seat" placeholder="可以不填" defaultValue={value("seat")} autoComplete="off" {...describe("seat")} />
        <Err name="seat" />
      </label>
      <div className="two">
        <label>開場時間
          <input className="field" type="time" name="doorTime" defaultValue={value("doorTime")} {...describe("doorTime")} />
          <Err name="doorTime" />
        </label>
        <label>開演時間
          <input className="field" type="time" name="startTime" defaultValue={value("startTime")} {...describe("startTime")} />
          <Err name="startTime" />
        </label>
      </div>
      <label>票價
        <input className="field" name="price" inputMode="numeric" placeholder="只填數字，可以不填" defaultValue={value("price")} autoComplete="off" {...describe("price")} />
        <Err name="price" />
      </label>
      <label>心得
        <textarea className="field" name="note" rows={2} placeholder="一句話就好" defaultValue={value("note")} {...describe("note")} />
        <Err name="note" />
      </label>

      <details className="more" open={has("setlist", "merch") || !!error("setlist") || !!error("merch")}>
        <summary>歌單與周邊</summary>
        <label>歌單（一行一首）
          <textarea className="field" name="setlist" rows={5} defaultValue={value("setlist")} {...describe("setlist")} />
          <Err name="setlist" />
        </label>
        <label>周邊（一行一樣，後面可以加價格，例如：應援毛巾 600）
          <textarea className="field" name="merch" rows={3} defaultValue={value("merch")} {...describe("merch")} />
          <Err name="merch" />
        </label>
      </details>
      <details className="more" open={has("status", "saleDate") || !!error("status") || !!error("saleDate")}>
        <summary>票券計畫（還沒去的場次）</summary>
        <label>票券狀態
          {/* key:React 重設表單時不會依新的 defaultValue 更新 select 的選項,換 key 讓它重新掛載 */}
          <select key={value("status")} className="field" name="status" defaultValue={value("status")} {...describe("status")}>
            <option value="">不用填</option>
            {TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_LABEL[s]}</option>)}
          </select>
          <Err name="status" />
        </label>
        <label>開賣或抽選日
          <input className="field" type="date" name="saleDate" defaultValue={value("saleDate")} {...describe("saleDate")} />
          <Err name="saleDate" />
        </label>
      </details>

      {list("dl-artists", suggestions.artists)}
      {list("dl-venues", suggestions.venues)}
      {list("dl-cities", suggestions.cities)}

      <div className="row">
        <Link className="btn" href={cancelHref}>取消</Link>
        <button className="btn solid" disabled={pending}>{pending ? "儲存中…" : "儲存"}</button>
      </div>
    </form>
  );
}
