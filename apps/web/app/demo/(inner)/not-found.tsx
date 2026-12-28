import Link from "next/link";

/** 示範裡找不到的場次。全站的 404 會說「這一場不是你的」並連回要登入的首頁,對沒有帳號的人不適用 */
export default function DemoNotFound() {
  return (
    <main id="main" tabIndex={-1}>
      <div className="empty-state lost">
        <h1>這裡沒有星星。</h1>
        <p>示範裡沒有這一場。</p>
        <Link className="btn solid" href="/demo">回示範的星空</Link>
      </div>
    </main>
  );
}
