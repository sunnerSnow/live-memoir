import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listPlaceRows } from "@/lib/places";
import { logout } from "../../login/actions";
import { ImportBackup } from "../memoir/ImportBackup";
import { PasswordForm } from "./PasswordForm";

export const metadata = { title: "設定" };

/** 設定:跟「我」有關的東西都在這一頁 —— 帳號、密碼、常用場地、備份、登出。每一頁的頁首都有連結過來(首頁在標誌旁邊,其他頁在「新增一場」旁邊)。 */
export default async function AccountPage() {
  const user = await requireUser();
  const places = await listPlaceRows(user.id);
  const cities = places.filter((p) => p.venue === "").length;
  const venues = places.length - cities;
  return (
    <main id="main" tabIndex={-1}>
      <section className="sheet settings">
        {/* 寬螢幕時「我是誰」在左邊、各項設定在右邊;窄螢幕就是由上往下 */}
        <div className="settings-me">
          <h1>設定</h1>
          <dl>
            <dt>名字</dt><dd>{user.name}</dd>
            <dt>Email</dt><dd>{user.email}</dd>
          </dl>
        </div>
        <div className="settings-body">
          <h2>常用場地</h2>
          <p className="small">
            {places.length > 0
              ? `新增一場時可以直接選的城市有 ${cities} 個、場館 ${venues} 個。`
              : "還沒有挑。挑好之後，新增一場時城市和場館就能用選的。"}
          </p>
          <div className="row left">
            <Link className="btn" href="/places">{places.length > 0 ? "管理常用場地" : "挑常用場地"}</Link>
          </div>

          <h2>備份</h2>
          <p className="small">匯出的檔案裡是你所有的場次（不含照片），可以再匯入回來；重複的場次不會多出一份。</p>
          <div className="row left">
            <a className="btn" href="/backup" download>匯出備份</a>
            <ImportBackup />
          </div>

          <h2>更改密碼</h2>
          <PasswordForm email={user.email} />
          <p className="small">忘記目前的密碼時，請找管理者重設。</p>

          <h2>登出</h2>
          <p className="small">只登出這一台裝置。</p>
          <form className="row left" action={logout}><button className="btn">登出</button></form>

          <div className="row">
            <Link className="btn solid" href="/memoir">回回憶錄</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
