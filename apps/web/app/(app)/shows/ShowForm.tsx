"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { TICKET_STATUSES, TICKET_STATUS_LABEL, mergeScan, placeNames, type Places, type ShowField } from "@live-memoir/core";
import type { ShowFormState } from "./actions";
import { PlaceFields } from "./PlaceFields";
import { scanTicket } from "./scan";
import { shrink } from "./shrink";

type Props = {
  title: string;
  action: (prev: ShowFormState, formData: FormData) => Promise<ShowFormState>;
  /** 編輯時的現有值;鍵名與表單欄位相同 */
  initial: Record<string, string>;
  /** 這個使用者的常用場地:國家 → 城市 → 場館選單的選項 */
  places: Places;
  cancelHref: string;
  suggestions: { artists: string[]; venues: string[]; cities: string[] };
  /** 票根照片:`enabled` 是伺服器有沒有設定儲存空間,`current` 是編輯時現有照片的網址 */
  photo: { enabled: boolean; current: string | null };
  /** 伺服器有沒有設定辨識用的金鑰;沒有就不顯示「拍票券」 */
  canScan: boolean;
};

type Picked = { blob: Blob; preview: string };
/** 辨識填進來的值。`after` 記下當時的表單狀態:之後表單送出、伺服器回了新的狀態,就以伺服器回的為準 */
type Filled = { values: Record<string, string>; after: ShowFormState; rev: number };

const empty: ShowFormState = {};

/** useSyncExternalStore 用的空訂閱:「是不是已經在瀏覽器上接手」不會再變,沒有東西要訂閱 */
const noSubscription = () => () => {};

/**
 * 新增/編輯一場的表單。欄位不受控:值由瀏覽器管,送出後由 server action 驗證;
 * 驗證沒過時表單不重設,填過的值留在畫面上(action 也會把值帶回來,重新掛載欄位時當 defaultValue)。
 *
 * 照片與「拍票券」是使用者按了才發生的事,都寫在事件處理裡,沒有 Effect:
 * 選的照片先在瀏覽器縮小,留在 state 裡,送出時才塞進表單資料;
 * 辨識回來的值和已經填的合併後當成新的 defaultValue,換 key 讓欄位重新掛載。
 */
export function ShowForm({ title, action, initial, cancelHref, suggestions, places, photo, canScan }: Props) {
  const [state, formAction, pending] = useActionState(action, empty);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [removed, setRemoved] = useState(false);
  const [photoError, setPhotoError] = useState("");
  /** 選的照片正在縮小(大圖在慢的手機上要一兩秒);這時先不讓儲存,不然照片會來不及跟上 */
  const [shrinking, setShrinking] = useState(false);
  const [filled, setFilled] = useState<Filled | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const scanInput = useRef<HTMLInputElement>(null);

  const scanned = filled !== null && filled.after === state ? filled.values : undefined;
  const value = (name: string) => scanned?.[name] ?? state.values?.[name] ?? initial[name] ?? "";
  const shownPhoto = picked?.preview ?? (removed ? null : photo.current);

  // 用 onSubmit 自己送,不用 <form action>:後者在動作結束後會把整張表單重設回預設值,
  // 驗證沒過時國家、城市、場館的選單會跳回一開始的選項(畫面和實際送出的值對不上)。
  // 自己送就不會重設,使用者填的東西原封不動留在畫面上。
  // 代價:頁面的程式還沒載好時 onSubmit 還沒接上,所以那之前「儲存」按不下去(ready),
  // <form> 上的 method="post" 是再一層保險(萬一還是送出了,欄位不會用 GET 跑到網址上)
  // 伺服器畫出來的 HTML 是 false,瀏覽器接手後是 true;不是 Effect,也沒有訂閱任何東西
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    // 有新選的就換上(原本那張有沒有按過拿掉都一樣);沒有新選的、又拿掉了原本那張,才是拿掉
    if (picked) data.set("photo", picked.blob, "photo.jpg");
    else if (removed) data.set("photoRemove", "1");
    startTransition(() => formAction(data));
  };

  // 剛選的那張還沒存:拿掉它就回到原本的樣子(編輯時是原本的照片)。再按一次才是拿掉原本那張
  // 辨識或縮圖進行中,照片的兩個按鈕都先不能按:不然前一張還在處理又選了一張,最後留下哪張說不準
  const photoBusy = scanning || shrinking;
  const removePhoto = () => {
    if (photoBusy) return;
    if (picked) setPicked(null);
    else setRemoved(true);
  };

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setShrinking(true);
    try {
      setPicked(await shrink(file, 1000, 0.82));
      setPhotoError("");
    } catch {
      setPhotoError("這個檔案不是可以顯示的圖片，請換一張。");
    } finally {
      setShrinking(false);
    }
  };

  const scan = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanning(true);
    setScanMessage("正在讀票券…");
    try {
      const data = new FormData();
      data.set("image", (await shrink(file, 1600, 0.85)).blob, "ticket.jpg");
      const result = await scanTicket(data);
      if (!result.ok) {
        setScanMessage(result.message);
        return;
      }
      // 已經填的留著,辨識讀到的蓋上去;國家跟著讀到的城市走(規則在 core 的 mergeScan)
      const current: Record<string, string> = {};
      if (form.current) for (const [key, v] of new FormData(form.current)) if (typeof v === "string") current[key] = v;
      const merged = mergeScan(current, result.values);
      setFilled((prev) => ({ values: merged, after: state, rev: (prev?.rev ?? 0) + 1 }));
      // 票券照片順便當票根照片 —— 只在這一場還沒有照片的時候。已經有的(原本的,或剛剛自己選的)不去動它
      const usePhoto = photo.enabled && shownPhoto === null;
      if (usePhoto) {
        // 辨識期間照片的按鈕是停用的、照片還在縮小時這顆按鈕也按不了,所以這裡看到的「還沒有照片」不會過期
        setPicked(await shrink(file, 1000, 0.82));
        setPhotoError("");
      }
      setScanMessage(`已填入 ${Object.keys(result.values).length} 個欄位，核對後再儲存。${usePhoto ? "這張照片會放在票根上，不要的話可以在下面拿掉。" : ""}`);
    } catch {
      setScanMessage("沒辦法讀這張照片，請確認網路後再試，或直接手動填。");
    } finally {
      setScanning(false);
    }
  };

  const error = (name: ShowField) => state.errors?.[name];
  const describe = (name: ShowField) => (error(name) ? { "aria-invalid": true, "aria-describedby": `err-${name}` } as const : {});
  const Err = ({ name }: { name: ShowField }) => (error(name) ? <span className="err" id={`err-${name}`}>{error(name)}</span> : null);
  const has = (...names: string[]) => names.some((n) => value(n) !== "");
  const mine = placeNames(places);
  const list = (id: string, items: string[]) => (
    <datalist id={id}>{items.map((v) => <option key={v} value={v} />)}</datalist>
  );

  return (
    <form className="sheet form" method="post" onSubmit={submit} ref={form}>
      <h1>{title}</h1>
      {state.message ? <p className="notice" role="alert">{state.message}</p> : null}

      {canScan ? (
        <div className="scan">
          {/* 用 aria-disabled 而不是 disabled:disabled 會讓按鈕失去焦點,辨識完鍵盤使用者就不知道自己在哪 */}
          <button type="button" className="btn" aria-disabled={scanning || pending || shrinking} onClick={() => { if (!scanning && !pending && !shrinking) scanInput.current?.click(); }}>拍票券，自動填入</button>
          <p className="scan-msg" role="status">{scanMessage}</p>
          <p className="small">票券照片會送到 Google 的 Gemini 辨識。</p>
          <input ref={scanInput} type="file" accept="image/*" hidden onChange={scan} aria-label="選一張票券照片來辨識" />
        </div>
      ) : null}

      {/* key:辨識填入後換一組新的 defaultValue,要重新掛載欄位才會顯示 */}
      <div className="fields" key={filled?.rev ?? 0}>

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
      <PlaceFields
        initial={{ country: value("country"), city: value("city"), venue: value("venue") }}
        errors={{ country: error("country"), city: error("city"), venue: error("venue") }}
        places={places}
      />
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
          <select className="field" name="status" defaultValue={value("status")} {...describe("status")}>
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

      </div>

      {photo.enabled ? (
        <div className="photo-field">
          <span className="photo-label">票根照片</span>
          {shownPhoto ? <img className="photo-prev" src={shownPhoto} alt="票根上的照片" /> : null}
          <div className="row">
            {shownPhoto ? <button type="button" className="btn" aria-disabled={photoBusy} onClick={removePhoto}>拿掉照片</button> : null}
            <button type="button" className="btn" aria-disabled={photoBusy} onClick={() => { if (!photoBusy) photoInput.current?.click(); }}>{shownPhoto ? "換一張照片" : "加一張照片"}</button>
          </div>
          {photoError ? <span className="err" role="alert">{photoError}</span> : null}
          <p className="small">照片會貼在票根左邊，按「儲存」後才會換上。備份檔不包含照片。</p>
          <input ref={photoInput} type="file" accept="image/*" hidden onChange={pickPhoto} aria-label="選一張照片" />
        </div>
      ) : null}

      {list("dl-artists", suggestions.artists)}
      {/* 自動完成:以前填過的,加上常用場地裡的(國家還沒選時城市和場館是用打的,這樣一樣看得到自己的清單) */}
      {list("dl-venues", [...new Set([...mine.venues, ...suggestions.venues])])}
      {list("dl-cities", [...new Set([...mine.cities, ...suggestions.cities])])}

      <div className="row">
        <Link className="btn" href={cancelHref}>取消</Link>
        <button className="btn solid" disabled={!ready || pending || scanning || shrinking}>{pending ? "儲存中…" : shrinking ? "照片處理中…" : "儲存"}</button>
      </div>
    </form>
  );
}
