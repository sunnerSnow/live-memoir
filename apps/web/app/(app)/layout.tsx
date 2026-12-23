import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Brand } from "../_components/Brand";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="wrap">
      <header className="top">
        <Brand href="/" />
        <Link className="btn solid" href="/shows/new">新增一場</Link>
      </header>
      {children}
    </div>
  );
}
