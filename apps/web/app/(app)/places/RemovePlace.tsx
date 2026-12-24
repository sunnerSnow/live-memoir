"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/**
 * 刪除常用場地的一筆。給了 `confirmText`(刪的是底下還有場館的城市)會先問一次,按取消就不送出。
 * 確認是使用者按下去那一刻的事,所以寫在 onSubmit,不是 Effect。
 *
 * 要確認的按鈕在頁面程式載好之前先停用:那時 onSubmit 還沒接上,按了會跳過確認直接刪掉。
 * 「載好了沒」用 useSyncExternalStore 讀(伺服器 false、瀏覽器 true),和 ShowForm 的儲存按鈕同一個做法。
 */
export function RemovePlace({ action, label, confirmText }: { action: () => Promise<void>; label: string; confirmText?: string }) {
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  return (
    <form action={action} onSubmit={(e) => { if (confirmText && !window.confirm(confirmText)) e.preventDefault(); }}>
      <button className="btn danger" aria-label={label} disabled={confirmText !== undefined && !ready}>刪除</button>
    </form>
  );
}
