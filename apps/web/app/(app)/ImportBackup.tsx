"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { importBackup } from "./shows/actions";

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
    // 伺服器端 action 的上限是 4MB(next.config.ts);用實際的位元組數判斷,留一點餘裕給傳輸格式
    if (new Blob([payload]).size > 3_500_000) {
      setMessage("這個備份檔的文字內容超過 3.5 MB，一次匯不進來。");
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
        setMessage("匯入沒有成功，回憶錄沒有變動。請再試一次。");
      }
    });
  };

  return (
    <>
      <button type="button" className="linkish" onClick={() => input.current?.click()} disabled={pending}>
        {pending ? "匯入中…" : "匯入備份"}
      </button>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={onFile} />
      {message ? <span role="alert">{message}</span> : null}
    </>
  );
}
