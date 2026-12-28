import type { Metadata, Viewport } from "next";
import { Bodoni_Moda } from "next/font/google";
import { CjkFonts } from "./_components/CjkFonts";
import "./globals.css";

// 字體在 build 時下載、和網站放在同一個網域(next/font),不用連 Google。
// 數字和英文的 Bodoni 很小,直接放進第一次畫面;中文字體很大,延後載入(見 CjkFonts)。
const bodoni = Bodoni_Moda({ subsets: ["latin"], axes: ["opsz"], display: "swap", variable: "--font-bodoni" });

export const metadata: Metadata = {
  title: { default: "現場回憶錄", template: "%s｜現場回憶錄" },
  description: "把你去過的每一場演唱會收成一片星空：票根、月份、歌單、周邊和統計。",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#07124f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={bodoni.variable}>
      <body>
        <a className="skip" href="#main">跳到內容</a>
        {children}
        <CjkFonts />
      </body>
    </html>
  );
}
