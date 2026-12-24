import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PasswordForm } from "./PasswordForm";

export const metadata = { title: "帳號" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <main id="main" tabIndex={-1}>
      <section className="sheet">
        <h1>帳號</h1>
        <dl>
          <dt>名字</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
        </dl>
        <h2>更改密碼</h2>
        <PasswordForm email={user.email} />
        <p className="small">忘記目前的密碼時，請找管理者重設。</p>
        <div className="row">
          <Link className="btn" href="/memoir">回回憶錄</Link>
        </div>
      </section>
    </main>
  );
}
