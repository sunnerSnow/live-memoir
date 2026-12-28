import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Brand } from "../_components/Brand";
import { Sky } from "../_components/Sky";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <Sky />
      <div className="wrap">
      <header className="top">
        <Brand href="/" />
        <nav className="top-go" aria-label="主要功能">
          <Link className="linkish" href="/account">設定</Link>
          <Link className="btn solid" href="/shows/new">新增一場</Link>
        </nav>
      </header>
      {children}
      </div>
    </>
  );
}
