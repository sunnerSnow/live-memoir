"use client";

import dynamic from "next/dynamic";

// ssr: false 只能寫在 client component 裡,所以多這一層。
// 抓不到(網路斷了一下、重新部署後的舊分頁)時換成什麼都不畫:沒有這個 catch,整頁會變成錯誤畫面。
const Faces = dynamic(() => import("./CjkFontFaces").catch(() => ({ default: () => null })), { ssr: false });

/**
 * 中文字體:畫面先用系統字出來,這裡等頁面可以操作之後才去抓字體清單,抓到再換上。
 * 沒有 JavaScript 或抓不到時,就一直是系統字,內容不受影響。
 */
export function CjkFonts() {
  return <Faces />;
}
