"use client";

import { Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";

// 中文字體在 build 時下載、和網站放在同一個網域(next/font),不用連 Google。
// 光是「哪一段字在哪個檔」的清單就有 500 KB,所以這個檔只給 CjkFonts 延後載入,不能從 layout 直接 import:
// 一旦直接 import,那份清單會變成擋住第一次畫面的樣式表(實測回憶錄頁慢了一秒)。
const sans = Noto_Sans_TC({ weight: ["500", "700", "900"], display: "swap", preload: false });
const serifTc = Noto_Serif_TC({ weight: ["400", "600"], display: "swap", preload: false });

/** 把 globals.css 裡先用系統字的兩個變數,換成下載好的字體。 */
export default function CjkFontFaces() {
  return <style>{`html:root{--font-sans:${sans.style.fontFamily};--font-serif-tc:${serifTc.style.fontFamily}}`}</style>;
}
