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
        <Link className="btn solid" href="/shows/new">新增一場</Link>
      </header>
      {children}
      </div>
    </>
  );
}
