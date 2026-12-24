import Link from "next/link";
import { Sky } from "./_components/Sky";

export default function NotFound() {
  return (
    <>
    <Sky />
    <main className="login" id="main" tabIndex={-1}>
      <div className="empty-state">
        <p>這裡沒有星星。<br />這一頁不存在，或這一場不是你的。</p>
        <Link className="btn solid" href="/">回首頁</Link>
      </div>
    </main>
    </>
  );
}
