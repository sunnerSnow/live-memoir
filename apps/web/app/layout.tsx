import type { Metadata, Viewport } from "next";
import { Sky } from "./_components/Sky";
import "./globals.css";

export const metadata: Metadata = {
  title: "現場回憶錄",
  description: "把你去過的每一場演唱會收成一片星空：票根、月份、歌單、周邊和統計。",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#07124f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,500..800&family=Noto+Sans+TC:wght@500;700;900&family=Noto+Serif+TC:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <a className="skip" href="#main">跳到內容</a>
        <Sky />
        {children}
      </body>
    </html>
  );
}
