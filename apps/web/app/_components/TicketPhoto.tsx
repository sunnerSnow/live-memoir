"use client";

import { useState } from "react";

/**
 * 票根上的照片。載不到(儲存空間故障、檔案不見)就整個不畫,票根照樣顯示色塊和藝人的第一個字,
 * 不留一個空的白框。
 *
 * 伺服器先畫好的 `<img>` 可能在 React 接手之前就載入失敗,那時 `onError` 已經錯過了,
 * 所以掛上去的當下再看一次(`complete` 而且沒有寬度 = 已經失敗)。這是看 DOM 的狀態,不是 Effect。
 */
export function TicketPhoto({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    // 一般的 <img>:照片要帶登入 cookie 從自己的路由拿,不經 next/image 的最佳化服務
    <img
      className="ph" src={src} alt="" loading="lazy" decoding="async"
      onError={() => setBroken(true)}
      ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setBroken(true); }}
    />
  );
}
