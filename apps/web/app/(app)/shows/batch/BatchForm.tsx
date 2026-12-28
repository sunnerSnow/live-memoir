"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { COUNTRY_CODES, COUNTRY_LABEL, COUNTRY_UNSET, SCAN_BATCH_MAX, batchPlan, mergeScan, type ShowField } from "@live-memoir/core";
import { saveBatchShow } from "../actions";
import { scanTicket } from "../scan";
import { shrink } from "../shrink";
import { addDraft, claimDraft, dropDraft, editDraft, loadDraft } from "./draft";

type Row = {
  key: number;
  preview: string;
  /** 存的時候當票根照片的那一張(已經縮小) */
  photo: Blob;
  /** 欄位一開始的值:辨識讀到的,或存檔沒過時使用者剛剛填的 */
  values: Record<string, string>;
  /** 每換一次 `values` 就加一,欄位才會用新的值重新掛載 */
  rev: number;
  state: "reading" | "ready" | "saving" | "saved";
  note: string;
  errors: Partial<Record<ShowField, string>>;
  showId?: string;
  /** 連線斷在半路、不確定存了沒:在這一列放一個開新分頁的回憶錄連結 */
  unsure?: boolean;
  /** 這一列沒有(或已經不在)暫存裡:存的時候不去暫存佔位,直接送 */
  loose?: boolean;
  /** 使用者決定照樣存:暫存裡可能還有這一列,但佔不到或改不了,存的時候不經佔位 */
  force?: boolean;
  /**
   * 上次送去辨識後沒等到結果就離開:結果可能晚一點才寫進暫存。
   * 這段期間不顯示欄位、也不跟著儲存(空欄位寫回暫存會把晚到的結果蓋掉),只能「再看一次」或「不等了」
   */
  pending?: boolean;
};

const SHOWN = [
  ["date", "日期", "date"],
  ["artists", "藝人（多組用「、」分開）", "text"],
  ["title", "演出名稱", "text"],
  ["venue", "場館", "text"],
  ["city", "城市", "text"],
  ["seat", "座位", "text"],
] as const;
/** 辨識讀得到、但清單上不顯示的欄位:原樣帶著一起存,存完可以到那一場去改 */
const CARRIED = ["startTime", "price"] as const;

/** `owner` 是登入者的 id,只用來分開同一個瀏覽器裡不同人的暫存清單 */
type Props = { left: number; limit: number; keepPhotos: boolean; owner: string };

const UNSURE_NOTE = "連線中斷，不確定這一場有沒有存進去。先開回憶錄看看：已經有了就按「移除」，沒有就按「還是要存」。";
const GONE_NOTE = "這一張在暫存裡找不到了，可能已經在別的分頁存過或移除，現在只留在這一頁。先開回憶錄看看：已經有了就按「移除」，沒有就按「還是要存」。";
const PENDING_NOTE = "這一張上次送去辨識後沒有等到結果。按「再看一次」看有沒有讀好；上次是重新整理或關掉分頁離開的話結果不會回來，按「不等了，手動填」。";
const STUCK_NOTE = "這台裝置的暫存現在讀寫不了，沒辦法確認這一場有沒有在別的分頁存過，所以沒有送出。確定沒存過就按「還是要存」；存完後如果重新整理又看到它，請按「移除」。";
const UNSURE_AGAIN = "這一場上次送出後沒有等到結果（或正在另一個分頁儲存）。先開回憶錄看看：已經有了就按「移除」，沒有就按「還是要存」。";

/**
 * 選照片、辨識、儲存都是使用者按出來的,寫在事件處理裡。
 * 欄位不受控(和新增一場的表單一樣),存的時候直接從表單讀。
 * 還沒存的清單同時暫存在瀏覽器的 IndexedDB(`draft.ts`):寫入都在事件處理裡,
 * 只有「打開這一頁時把上次的清單讀回來」是 Effect(同步 React 以外的瀏覽器儲存空間)。
 */
export function BatchForm({ left: leftAtStart, limit, keepPhotos, owner }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  /** 上次的清單讀回來了沒:讀回來之前不能選照片,免得超過一次十張 */
  const [loaded, setLoaded] = useState(false);
  /** 暫存到目前為止都寫得進去(無痕模式、空間滿了就不行)。哪幾列確定不在暫存裡,另外記在那一列的 `loose` */
  const [kept, setKept] = useState(true);
  const [left, setLeft] = useState(leftAtStart);
  const [busy, setBusy] = useState<"" | "reading" | "saving">("");
  const [message, setMessage] = useState("");
  /** 列的編號用時間:兩個分頁各自加照片也不會撞號,讀回來時照編號排就是加入的順序 */
  const lastKey = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  /** 表單還在不在畫面上:離開這一頁之後,還沒送的照片就不要再送去辨識(不然會白白扣掉用量) */
  const formEl = useRef<HTMLFormElement>(null);

  const patch = (key: number, change: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  /** 暫存寫不進去就改口:畫面上不能再說「清單會留著」 */
  const keep = (written: Promise<boolean>) => void written.then((ok) => { if (!ok) setKept(false); });
  /** 改暫存裡的一列。寫不進去就改口;那一列已經不在暫存裡(別的分頁處理掉、瀏覽器清掉)就在列上說明,請使用者確認 */
  const keepEdit = (key: number, edited: ReturnType<typeof editDraft>) => void edited.then((result) => {
    if (result === "fail") setKept(false);
    if (result === "gone") setRows((all) => all.map((r) => (r.key === key && r.state === "ready" && !r.loose ? { ...r, unsure: true, loose: true, note: GONE_NOTE } : r)));
  });

  // 同步的外部系統:瀏覽器的 IndexedDB。打開這一頁時把這個人上次沒存完的清單讀回來;
  // cleanup 讓離開之後(或 Strict Mode 的第一輪)才回來的結果不再寫進 state
  useEffect(() => {
    let live = true;
    void loadDraft(owner).then((found) => {
      if (!live) return;
      if (found === null) {
        setKept(false);
        setMessage("讀不到這台裝置上暫存的清單。上次如果有沒存完的，先不要重選照片，重新整理這一頁再試一次。");
      } else if (found.length > 0) {
        setRows(found.map((d) => ({
          key: d.key, preview: d.preview, photo: d.photo, values: d.values, rev: 0, state: "ready", errors: {},
          unsure: d.unsure, pending: d.reading && !d.unsure,
          note: d.unsure ? UNSURE_AGAIN : d.reading ? PENDING_NOTE : "上次留下的，請核對後再存。",
        })));
        setMessage(`上次還沒存的 ${found.length} 張還在，核對後可以繼續存。${found.some((d) => d.reading) ? "上次辨識到一半就離開了：還沒輪到的照片沒有收進來，要再選一次。" : ""}`);
      }
      setLoaded(true);
    });
    return () => { live = false; };
  }, [owner]);
  const waiting = rows.filter((r) => r.state !== "saved");
  const saved = rows.length - waiting.length;

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (files.length === 0 || busy !== "" || !loaded) return;
    const plan = batchPlan(files.length, waiting.length, left);
    if (plan.take === 0) {
      setMessage(`一次最多 ${SCAN_BATCH_MAX} 張。先把清單上的存起來或移除，再選下一批。`);
      return;
    }
    setBusy("reading");
    setMessage(plan.dropped > 0 ? `一次最多 ${SCAN_BATCH_MAX} 張，後面 ${plan.dropped} 張沒有收，存完這批再選。` : "");
    let canScan = plan.scan;
    let unreadable = 0;
    /** 辨識服務不收的原因;有值之後剩下的照片不再送(照片照樣放進清單) */
    let stopped = "";
    let skipped = 0;
    /** 這一列有結果了 */
    const settle = (key: number, note: string, values?: Record<string, string>) => patch(key, { state: "ready", note, ...(values ? { values, rev: 1 } : {}) });
    /** 送出去辨識的那一列回來了:暫存也記下來。人離開又回來、已經自己動手填的話不蓋掉(`ifReading`) */
    const land = (key: number, values?: Record<string, string>) => keepEdit(key, editDraft(owner, key, { reading: false, ...(values ? { values } : {}) }, true));
    // 一張一張來:同時送會一起撞到對方的用量上限,手機的記憶體也撐不住十張大圖一起縮
    for (const file of files.slice(0, plan.take)) {
      if (!formEl.current) return;
      const key = (lastKey.current = Math.max(lastKey.current + 1, Date.now()));
      let listed = false;
      try {
        const small = await shrink(file, 1000, 0.82);
        const row: Row = { key, preview: small.preview, photo: small.blob, values: { country: COUNTRY_UNSET }, rev: 0, state: "reading", note: "正在讀票券…", errors: {} };
        setRows((all) => [...all, row]);
        listed = true;
        // 等它寫完再往下:後面改這一列的寫入要排在它之後
        if (!(await addDraft(owner, { key, preview: row.preview, photo: row.photo, values: row.values, reading: false, unsure: false }))) {
          // 沒寫進暫存(空間滿了、無痕模式不給存照片):這一列只活在這一頁,存的時候不能去暫存找它
          setKept(false);
          patch(key, { loose: true });
        }
        if (stopped !== "") {
          skipped += 1;
          settle(key, "沒有送去辨識，這張請手動填。");
          continue;
        }
        if (canScan <= 0) {
          settle(key, "這個月的辨識次數用完了，這張請手動填。");
          continue;
        }
        const data = new FormData();
        try {
          data.set("image", (await shrink(file, 1600, 0.85)).blob, "ticket.jpg");
          data.set("owner", owner);
        } catch {
          // 大圖縮不動(多半是手機記憶體不夠):這張沒有送出去、沒有扣次數,後面的照常
          settle(key, "這張照片太大，沒辦法送去辨識，請手動填。");
          continue;
        }
        // 縮圖的時候人走了:這一張也不送
        if (!formEl.current) return;
        // 要送出去了才記成「在等結果」:這時離開,回來會看到「沒有讀完」
        keepEdit(key, editDraft(owner, key, { reading: true }));
        const result = await scanTicket(data);
        // 伺服器說還剩幾張就照它的:沒有算到用量的(對方沒處理、照片被擋)不會少
        if (result.left !== undefined) {
          setLeft(result.left);
          canScan = result.left;
        }
        if (result.ok) {
          // 開場時間清單上沒有、也不會存:讀到了也不算、不留
          const read = { ...result.values };
          delete read.doorTime;
          const count = Object.keys(read).length;
          const values = mergeScan({ country: COUNTRY_UNSET }, read);
          settle(key, `讀到 ${count} 個欄位，請核對。`, values);
          land(key, values);
        } else {
          settle(key, result.message);
          land(key);
          if (result.stop) stopped = result.message;
        }
      } catch {
        // 縮圖失敗的那一張還沒進清單。進了清單的是送辨識時出錯(多半是連線):伺服器可能已經扣了次數,
        // 所以後面的不再送,免得一張都沒讀到卻把這個月扣光
        if (listed) {
          settle(key, "這張沒有讀成功，請手動填，或移除後再選一次。");
          land(key);
          stopped = "連線有問題，請確認網路。畫面上的剩餘張數可能不準，把清單存完後重新整理就會更新。";
        } else unreadable += 1;
      }
    }
    if (stopped !== "") setMessage((m) => `${m}${m ? " " : ""}${skipped > 0 ? `辨識中途停了，後面 ${skipped} 張沒有送去辨識：` : "辨識沒有完成："}${stopped}`);
    if (unreadable > 0) setMessage((m) => `${m}${m ? " " : ""}有 ${unreadable} 張打不開（可能不是圖片檔），沒有放進清單。`);
    setBusy("");
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy !== "") return;
    const form = new FormData(e.currentTarget);
    // 「不確定存了沒」的列不跟著送:伺服器可能已經有那一場,要使用者在那一列自己決定重存或移除
    const todo = rows.filter((r) => r.state === "ready" && !r.unsure && !r.pending);
    if (todo.length === 0) return;
    setBusy("saving");
    setMessage("");
    let ok = 0;
    let noPhoto = 0;
    let invalid = 0;
    let unsure = 0;
    let elsewhere = 0;
    let halted = "";
    // 一場一個請求:十張照片放在同一個請求裡會超過大小上限;其中一場沒過也不影響其他場
    for (const row of todo) {
      // 離開這一頁就不再存後面的:使用者看不到結果,也可能是反悔了
      if (!formEl.current) return;
      const values: Record<string, string> = {};
      const data = new FormData();
      for (const name of [...SHOWN.map(([n]) => n), "country", ...CARRIED]) {
        const v = form.get(`${row.key}:${name}`);
        values[name] = typeof v === "string" ? v : "";
        data.set(name, values[name]);
      }
      if (keepPhotos) data.set("photo", row.photo, "ticket.jpg");
      data.set("owner", owner);
      // 先在暫存裡佔住這一列:另一個分頁(或上一次沒等到結果的送出)已經處理過的,不再送一次。
      // 本來就不在暫存裡的列(`loose`)沒得佔,使用者決定照樣存的列(`force`)不佔,直接送
      const direct = row.loose === true || row.force === true;
      const claim = direct ? "off" : await claimDraft(owner, row.key);
      /** 剛剛才從暫存刪掉:這一列現在只活在這一頁,不送就沒了 */
      let dropped = false;
      if (claim === "off" && !direct) {
        // 這一列在暫存裡,卻佔不到(暫存突然打不開、空間滿了寫不進去)。照樣送的話,暫存裡留著的那一份
        // 重新整理後會像沒存過一樣再出現。所以先把它從暫存刪掉、只留在這一頁;刪不掉就不送,讓使用者決定
        setKept(false);
        if (await dropDraft(owner, row.key)) {
          dropped = true;
          patch(row.key, { loose: true });
        } else {
          elsewhere += 1;
          // 這一列還在暫存裡(刪不掉),所以不標成「沒有暫存」
          patch(row.key, { unsure: true, force: true, note: STUCK_NOTE });
          continue;
        }
      }
      if (claim === "gone") {
        // 可能是別的分頁存掉了,也可能是瀏覽器把暫存清掉了:分不出來,所以留在畫面上讓使用者決定,不直接丟掉
        elsewhere += 1;
        patch(row.key, { unsure: true, loose: true, note: GONE_NOTE });
        continue;
      }
      if (claim === "busy") {
        elsewhere += 1;
        patch(row.key, { unsure: true, note: UNSURE_AGAIN });
        continue;
      }
      // 佔住之後人走了:還沒送出去,把記號放掉,下次回來可以直接存。
      // 剛從暫存刪掉的那一列例外:它回不來了,照樣送完
      if (!formEl.current && !dropped) {
        void editDraft(owner, row.key, { values, unsure: false });
        return;
      }
      patch(row.key, { state: "saving", note: "儲存中…", errors: {}, unsure: false });
      try {
        const result = await saveBatchShow(data);
        if (result.ok) {
          ok += 1;
          if (!result.photoSaved) noPhoto += 1;
          patch(row.key, { state: "saved", showId: result.showId, note: result.photoSaved ? "已新增。" : "已新增，但照片沒有存成功，可以到這一場按「編輯」再放一次。" });
          keep(dropDraft(owner, row.key));
        } else {
          patch(row.key, { state: "ready", values, rev: row.rev + 1, note: result.message, errors: result.errors ?? {} });
          keepEdit(row.key, editDraft(owner, row.key, { values, unsure: false }));
          // 不是這一場的內容有問題(登入的帳號換了):後面的不用送,也不要說成「需要修正」
          if (result.stop) {
            halted = result.message;
            break;
          }
          invalid += 1;
        }
      } catch {
        unsure = 1;
        // 連線斷在半路:伺服器可能已經存了,只是回應沒回來。直接重存會多一場重複的,所以請使用者先確認
        // 暫存裡那一列維持「已送出、不知道結果」,重新整理後也還是這個狀態
        patch(row.key, { state: "ready", values, rev: row.rev + 1, unsure: true, note: UNSURE_NOTE });
        // (不經佔位直接送的列,暫存裡原本沒有這個記號,這裡補上)
        void editDraft(owner, row.key, { values, unsure: true });
        // 連線有問題:後面的先不送,它們還沒送出去,維持原樣等下一次儲存
        break;
      }
    }
    setBusy("");
    setMessage([
      `已新增 ${ok} 場${noPhoto > 0 ? `（其中 ${noPhoto} 場的照片沒有存成功）` : ""}。`,
      invalid > 0 ? `有 ${invalid} 場需要修正，請看那幾列的說明後再按一次儲存。` : "",
      unsure > 0 ? "有一場連線中斷、不確定存了沒，後面的還沒送出。那一場請照它的說明到回憶錄確認；其他的等網路恢復再按一次儲存。" : "",
      elsewhere > 0 ? `有 ${elsewhere} 張沒有送出，請看那幾列的說明。` : "",
      halted ? `沒有再往下存：${halted}` : "",
    ].join(""));
  };

  /** 「還是要存」:把暫存裡的「已送出」記號放掉。放不掉(暫存寫不進去)就改成不經佔位直接存,不然會一直被自己的記號擋住 */
  const stillSave = (key: number) => {
    patch(key, { unsure: false, note: "下一次按儲存時會再存一次。" });
    void editDraft(owner, key, { unsure: false }).then((result) => {
      if (result === "fail") {
        setKept(false);
        patch(key, { force: true });
      }
      if (result === "gone") patch(key, { loose: true });
    });
  };

  /** 「再看一次」:上次沒等到的辨識結果,後來有沒有寫進暫存 */
  const lookAgain = async (row: Row) => {
    const now = (await loadDraft(owner))?.find((d) => d.key === row.key);
    if (!now) patch(row.key, { note: "現在讀不到這一張的暫存，請手動填。", pending: false });
    else if (now.reading) patch(row.key, { note: "還沒有讀好。等一下再看一次；一直沒有就按「不等了，手動填」。" });
    else {
      const got = Object.entries(now.values).some(([name, value]) => name !== "country" && value !== "");
      patch(row.key, { values: now.values, rev: row.rev + 1, pending: false, note: got ? "讀好了，讀到的內容都填進來了，請核對。" : "辨識已經結束，但沒有讀到內容，請手動填。" });
    }
  };

  /** 「不等了，手動填」:之後才到的辨識結果不會再填進來(暫存裡標成不在等,晚到的寫入就不會蓋掉手填的) */
  const stopWaiting = (key: number) => {
    patch(key, { pending: false, note: "請手動填。晚到的辨識結果不會再填進來。" });
    keepEdit(key, editDraft(owner, key, { reading: false }));
  };

  const ready = rows.filter((r) => r.state === "ready" && !r.unsure && !r.pending).length;
  /** 確定不在暫存裡的列:離開這一頁就沒了 */
  const atRisk = waiting.filter((r) => r.loose).length;
  /** 畫面上能不能說「清單會留著」 */
  const safe = kept && atRisk === 0;

  return (
    <form className="sheet form batch" method="post" onSubmit={save} ref={formEl}
      // 使用者每改一個欄位,就把那一列目前填的內容寫進暫存(欄位不受控,所以從表單讀)
      onInput={(e) => {
        const name = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement ? e.target.name : "";
        const key = Number(name.split(":")[0]);
        if (!name.includes(":") || !Number.isFinite(key)) return;
        const form = new FormData(e.currentTarget);
        const values: Record<string, string> = {};
        for (const field of [...SHOWN.map(([n]) => n), "country", ...CARRIED]) {
          const v = form.get(`${key}:${field}`);
          values[field] = typeof v === "string" ? v : "";
        }
        // 使用者動過這一列,就不再是「沒讀完」
        keepEdit(key, editDraft(owner, key, { values, reading: false }));
      }}
      // 在欄位裡按 Enter(手機鍵盤的「前往」)不要把整份清單存出去:還沒核對的列會一起進資料庫
      onKeyDown={(e) => { if (e.key === "Enter" && (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) e.preventDefault(); }}>
      <h1>一次加很多張票券</h1>
      <p className="small">一次最多 {SCAN_BATCH_MAX} 張。每張會送到 Google 的 Gemini 辨識，讀到的內容請核對後再存。</p>
      <p className="small" role="status">這個月還可以辨識 <b>{left}</b> 張（每個月 {limit} 張，1 號重新計算）。{left === 0 ? "用完了也可以選照片，欄位自己填。" : ""}</p>
      <p className="small">{safe
        ? "已經放進清單、還沒存的票券會留在這台裝置的瀏覽器裡，重新整理或下次再打開這一頁都還在（最多留 30 天）。"
        : atRisk > 0 && kept
          ? `有 ${atRisk} 張沒有暫存在這台裝置上（列上有說明），離開這一頁就沒了。`
          : "這個瀏覽器現在沒辦法暫存清單（可能是無痕模式或空間滿了），剛加的照片和剛改的內容離開這一頁可能就沒了，請先存。"}</p>

      <div className="scan">
        {/* 用 aria-disabled 而不是 disabled:disabled 會讓按鈕失去焦點 */}
        <button type="button" className="btn" aria-disabled={busy !== "" || !loaded} onClick={() => { if (busy === "" && loaded) picker.current?.click(); }}>
          {busy === "reading" ? "正在讀票券…" : rows.length === 0 ? "選票券照片" : "再選幾張"}
        </button>
        <input ref={picker} type="file" accept="image/*" multiple hidden onChange={pick} aria-label="選票券照片，可以一次選很多張" />
        <p className="scan-msg" role="status">{message}</p>
      </div>

      <ol className="batch-list">
        {rows.map((row, i) => (
          <li key={row.key} className={`batch-row is-${row.state}`}>
            <div className="batch-head">
              {/* eslint-disable-next-line @next/next/no-img-element -- 瀏覽器裡剛縮好的圖,是 data URL */}
              <img src={row.preview} alt={`第 ${i + 1} 張票券的照片`} />
              <p className="batch-note" role="status">
                {row.note}
                {row.loose && !row.unsure && row.state !== "saved" ? " （這一張沒有暫存，離開這一頁就沒了。）" : null}
                {row.unsure ? <> <Link className="linkish" href="/memoir" target="_blank" rel="noopener">開回憶錄（新分頁）</Link></> : null}
              </p>
              {/* 還有沒存的列時開新分頁:留在這一頁比較好接著核對 */}
              {row.state === "saved" && row.showId ? <Link className="linkish" href={`/shows/${row.showId}`} {...(waiting.length > 0 ? { target: "_blank", rel: "noopener" } : {})}>看這一場</Link> : null}
              {row.state === "ready" && row.unsure ? (
                <button type="button" className="linkish" disabled={busy !== ""} onClick={() => stillSave(row.key)}>還是要存</button>
              ) : null}
              {row.state === "ready" && row.pending ? (
                <>
                  <button type="button" className="linkish" disabled={busy !== ""} onClick={() => lookAgain(row)}>再看一次</button>
                  <button type="button" className="linkish" disabled={busy !== ""} onClick={() => stopWaiting(row.key)}>不等了，手動填</button>
                </>
              ) : null}
              {row.state === "ready" ? (
                <button type="button" className="linkish" disabled={busy === "saving"} onClick={() => { setRows((all) => all.filter((r) => r.key !== row.key)); keep(dropDraft(owner, row.key)); }} aria-label={`移除第 ${i + 1} 張`}>移除</button>
              ) : null}
            </div>
            {(row.state === "ready" && !row.pending) || row.state === "saving" ? (
              <fieldset className="batch-fields" key={row.rev} disabled={busy === "saving"}>
                <legend>第 {i + 1} 張票券的內容</legend>
                {SHOWN.map(([name, label, type]) => (
                  <label key={name} className={name === "artists" || name === "title" ? "wide" : undefined}>
                    {label}
                    <input className="field" type={type} name={`${row.key}:${name}`} defaultValue={row.values[name] ?? ""} maxLength={type === "text" && name !== "artists" ? 200 : undefined}
                      {...(row.errors[name] ? { "aria-invalid": true, "aria-describedby": `err-${row.key}-${name}` } : {})} />
                    {row.errors[name] ? <span className="err" id={`err-${row.key}-${name}`}>{row.errors[name]}</span> : null}
                  </label>
                ))}
                <label>
                  國家
                  <select className="field" name={`${row.key}:country`} defaultValue={row.values.country ?? COUNTRY_UNSET}
                    {...(row.errors.country ? { "aria-invalid": true, "aria-describedby": `err-${row.key}-country` } : {})}>
                    <option value={COUNTRY_UNSET}>依城市判斷</option>
                    {COUNTRY_CODES.map((code) => <option key={code} value={code}>{COUNTRY_LABEL[code]}</option>)}
                    <option value="">其他</option>
                  </select>
                  {row.errors.country ? <span className="err" id={`err-${row.key}-country`}>{row.errors.country}</span> : null}
                </label>
                {CARRIED.map((name) => <input key={name} type="hidden" name={`${row.key}:${name}`} value={row.values[name] ?? ""} />)}
              </fieldset>
            ) : null}
          </li>
        ))}
      </ol>

      <div className="row">
        {busy === "saving" ? null : (
          <Link className="btn" href={saved > 0 ? "/memoir" : "/shows/new"}
            // 有列沒辦法暫存:離開這一頁,沒存的清單和照片就沒了(用掉的辨識次數也不會回來),先問一次
            onClick={(e) => { if (!safe && waiting.length > 0 && !window.confirm(`還有 ${waiting.length} 張沒有存，其中有些沒辦法暫存，離開這一頁可能就沒了。確定要離開嗎？`)) e.preventDefault(); }}>
            {saved > 0 ? "回回憶錄" : waiting.length > 0 && safe ? "先離開" : "取消"}
          </Link>
        )}
        {ready > 0 || busy === "saving" ? (
          <button className="btn solid" disabled={busy !== ""}>{busy === "saving" ? "儲存中…" : `儲存這 ${ready} 場`}</button>
        ) : null}
      </div>
    </form>
  );
}
