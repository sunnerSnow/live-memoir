# 現場回憶錄(live-memoir)

把去過的每一場演唱會收成一片夜空:星空首頁、票根牆、地圖、月份、統計、票券計畫。自己和朋友用,不對外開放註冊。

## 開始

需要 Node 22+、pnpm 10(`corepack enable` 後就有)、Docker。

```bash
cp .env.example .env          # 正式環境要換掉 SESSION_SECRET
docker compose up -d          # 本機資料庫,host port 5434
pnpm install
pnpm db:migrate
pnpm user:password --email you@example.com --name 你的名字   # 建帳號,密碼只印一次
pnpm dev                      # http://localhost:3000
```

要幫朋友開帳號、或忘記密碼,都是再跑一次 `pnpm user:password`。

## 結構

```
apps/web         Next.js 15:頁面、server actions(只做取資料 → 呼叫 core → 寫資料)
packages/core    業務邏輯(純函式):場次驗證、票根長相、統計、備份格式、密碼規則、登入次數限制
packages/db      Drizzle schema、migrations、建帳號指令
packages/auth    密碼雜湊(scrypt,node 專屬)
packages/config  環境變數驗證
prototype/       最初的單頁 HTML 原型,當設計參考;不會被建置,也不要再改
docs/            ADR、資料模型、路線圖
```

常用指令見 [CLAUDE.md](CLAUDE.md)。接下來要做什麼見 [docs/roadmap.md](docs/roadmap.md)。
