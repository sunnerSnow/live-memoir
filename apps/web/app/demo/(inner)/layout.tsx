import Link from "next/link";
import { Brand } from "../../_components/Brand";
import { Sky } from "../../_components/Sky";

/** 示範內頁的外框:和登入後的一樣,只是右上角是「登入」,而且最上面說明這是示範。不檢查登入(見 demo/page.tsx) */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Sky />
      <div className="wrap demo">
        <header className="top">
          <Brand href="/demo" />
          <nav className="top-go" aria-label="主要功能">
            <Link className="btn solid" href="/login">登入</Link>
          </nav>
        </header>
        <p className="notice demo-note">這是示範：演出是真的辦過或已公布的場次，但不是任何人的紀錄，座位與心得是虛構的。不能新增或修改。</p>
        {children}
      </div>
    </>
  );
}
