"use client";

import { useState } from "react";
import { ticketFileName, ticketPng, type TicketShow } from "./ticketImage";

/**
 * 「存成圖片」:把票根畫成 PNG。手機上交給系統的分享面板(可以存到相簿或傳給朋友),
 * 其他情況直接下載。整件事在按鈕的事件處理裡做完,沒有 Effect。
 */
export function SaveTicket({ show }: { show: TicketShow }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const save = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const { blob, photoMissing } = await ticketPng(show);
      setNote(photoMissing ? "照片載不到，這張圖上沒有照片。重新整理頁面後再存一次；還是不行的話，按「編輯」重新選照片。" : "");
      const name = ticketFileName(show);
      const file = new File([blob], name, { type: "image/png" });
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (e) {
          // 使用者自己關掉分享面板不算錯;其他情況(例如等太久、瀏覽器不讓分享)改用下載
          if (e instanceof DOMException && e.name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      // 等瀏覽器開始下載再釋放
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError("圖片存不了，請再試一次。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? "製作中…" : "存成圖片"}</button>
      {error ? <span className="err" role="alert">{error}</span> : null}
      {note ? <span className="small" role="status">{note}</span> : null}
    </>
  );
}
