import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Brand } from "../_components/Brand";
import { Sky } from "../_components/Sky";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "登入｜現場回憶錄" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <>
    <Sky />
    <main className="login" id="main" tabIndex={-1}>
      <div className="sheet">
        <Brand />
        <h1>每一場，<br />都是一顆星。</h1>
        <p>登入後，你的票根在每一台裝置上都看得到。</p>
        <LoginForm />
      </div>
    </main>
    </>
  );
}
