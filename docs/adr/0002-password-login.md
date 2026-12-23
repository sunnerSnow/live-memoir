# ADR-0002:email 加密碼登入,不寄信

- 狀態:採用
- 日期:2026-12-23

## 決定

- 密碼用 Node 內建的 scrypt 雜湊(`packages/auth`),不引入需要原生編譯的套件
- session 是 HMAC 簽章的 cookie(httpOnly、SameSite=Lax、正式環境 Secure),30 天,不存資料庫
- 沒有寄信管道:不做自助註冊、不做寄信重設密碼;建帳號與重設都用 `pnpm user:password`
- 登入次數限制:同一個 email 15 分鐘內 5 次、同一個 IP 20 次,紀錄存 `login_attempts`
- 登入失敗一律回同一句話,帳號不存在時也跑一次假雜湊比對

## 取捨

- 無狀態 session 不能單獨撤銷某一個登入;要全部登出就換 `SESSION_SECRET`。
  人數少、沒有敏感資料,先接受
- 朋友要改密碼得找管理者。之後可以加「登入後自己改密碼」的頁面(roadmap)
- 之後若要公開給所有人用,這一份要重做:自助註冊、信箱驗證、寄信重設
