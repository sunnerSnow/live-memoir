"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { importBackup } from "../shows/actions";

/**
 * 匯入備份檔。檔案在瀏覽器裡先讀成 JSON、拿掉照片(原型的備份把照片整張存在裡面,
 * 一份可以好幾 MB),再把剩下的文字交給伺服器 —— 伺服器會重新驗證每一列,
 * 這裡的整理只是為了不要上傳用不到的東西。
 */
export function ImportBackup() {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    let rows: unknown;
    try {
      const json: unknown = JSON.parse(await file.text());
      rows = Array.isArray(json) ? json : (json as { shows?: unknown } | null)?.shows;
    } catch {
      rows = null;
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      setMessage("這個檔案不是回憶錄的備份檔，或裡面沒有場次。");
      return;
    }
    const slim = rows.map((row: unknown) => {
      if (row === null || typeof row !== "object") return row;
      const { photo: _photo, credit: _credit, ...rest } = row as Record<string, unknown>;
      return rest;
    });
    const payload = JSON.stringify(slim);
    // 伺服器端 action 的上限是 4MB(next.config.ts)。實際送出的是「參數陣列再序列化一次」的內容,
    // 引號與反斜線會再被跳脫而變大,所以量的是那個形狀的位元組數,不是 payload 本身
    if (new Blob([JSON.stringify([payload])]).size > 3_800_000) {
      setMessage("這個備份檔太大了，一次匯不進來。請把裡面的場次分成兩個檔案再匯入。");
      return;
    }
    setMessage("");
    startTransition(async () => {
      try {
        const result = await importBackup(payload);
        // 成功時 action 會直接轉址,走到這裡代表沒有匯入任何東西
        if (result?.error) setMessage(result.error);
      } catch (err) {
        // 轉址在 Next 裡是用丟例外實作的,要原樣往上丟
        unstable_rethrow(err);
        // 也可能是伺服器已經寫入、回應在路上斷了,所以不能說「沒有變動」
        setMessage("不確定有沒有匯入成功。請重新整理頁面確認；再匯入一次也不會重複。");
      }
    });
  };

  return (
    <>
      <button type="button" className="btn" onClick={() => input.current?.click()} disabled={pending}>
        {pending ? "匯入中…" : "匯入備份"}
      </button>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={onFile} />
      {message ? <p className="small" role="alert">{message}</p> : null}
    </>
  );
}
