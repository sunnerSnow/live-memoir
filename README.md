# 現場回憶錄(live-memoir)

把去過的每一場演唱會收成一片夜空:星空首頁、票根牆、地圖、月份、統計、票券計畫。自己和朋友用,不對外開放註冊。

## 開始

需要 Node 22+、pnpm 10(`corepack enable` 後就有)、Docker。

```bash
cp .env.example .env          # 正式環境要換掉 SESSION_SECRET
docker compose up -d          # 本機資料庫(host port 5434)與照片儲存空間(host port 9094)
pnpm install
pnpm db:migrate
pnpm user:password --email you@example.com --name 你的名字   # 建帳號,密碼只印一次
pnpm dev                      # http://localhost:3000
```

要幫朋友開帳號、或忘記密碼,都是再跑一次 `pnpm user:password`。

兩個選用的功能靠環境變數開關,沒填就不會出現在畫面上(寫法見 `.env.example`):

- **票根照片**:`S3_ENDPOINT`、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`。
  `.env.example` 的預設值連的是 docker compose 的本機儲存空間;`.env` 是舊的話要自己補上這四行。
- **拍票券,自動填入**:`GEMINI_API_KEY`(到 Google AI Studio 申請)。票券照片會送到 Google 辨識。
  每個人每個月可以辨識 10 張,要改就設 `SCAN_MONTHLY_LIMIT`(0 = 不開放)。有金鑰時「新增一場」底下會多一個「一次加很多張」。

## 部署(Vercel)

2026-12-24 照這些步驟部署過一次(Neon + Vercel + R2;拍票券還沒開)。順序有意義:資料庫要先準備好,Vercel 一匯入就會開始部署。

下面的指令寫 `pnpm`;電腦上沒有這個指令(出現「not recognized」)時,前面加 `corepack`,例如 `corepack pnpm --filter …`。

1. **資料庫**:在 Neon 開一個 Project(Postgres 17、Region 選 Singapore,建立後不能改;其他附加服務都不用開)。Neon 會給兩種連線字串:
   帶 `-pooler` 的(有連線池)給網站用;不帶的(直連)給下面的 migration 和建帳號指令用。
2. **套 migration、建帳號**(在自己電腦上,用**直連**的連線字串)。連線字串裡有 `&`,一定要用引號包起來,
   不然指令會被切成兩段、改到本機的資料庫去:

   ```bash
   # bash
   DATABASE_URL='<直連的連線字串>' pnpm --filter @live-memoir/db migrate
   DATABASE_URL='<直連的連線字串>' pnpm --filter @live-memoir/db user:password --email you@example.com --name 你的名字
   ```

   ```powershell
   # PowerShell:變數會留在這個視窗裡,做完一定要清掉,不然之後在同一個視窗跑 pnpm dev、pnpm db:migrate 都會連到正式資料庫
   $env:DATABASE_URL = '<直連的連線字串>'
   pnpm --filter @live-memoir/db migrate
   pnpm --filter @live-memoir/db user:password --email you@example.com --name 你的名字
   Remove-Item Env:DATABASE_URL
   ```

3. **照片儲存空間**(要用照片才需要):在 Cloudflare R2 建一個 bucket(Location 用 Automatic、Storage Class 用 Standard),
   **不要開公開存取**,再建一組 API token:權限 Object Read & Write,範圍只包含這個 bucket。
4. **Vercel 專案**:匯入這個 repo,Root Directory 選 `apps/web`,Framework 選 Next.js。
   **在匯入的畫面就把環境變數填好**(Production),不然第一次部署會失敗:
   - `DATABASE_URL`:帶 `-pooler` 的那一個
   - `SESSION_SECRET`:隨機值,產生方式見 `.env.example`。**不要設 `ALLOW_EXAMPLE_SESSION_SECRET`**
   - 要用照片:`S3_ENDPOINT`(`https://<帳號 ID>.r2.cloudflarestorage.com`)、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`
   - 要用拍票券:`GEMINI_API_KEY`(選填 `SCAN_MONTHLY_LIMIT`:每人每月辨識幾張,不填是 10)
5. **區域**:`apps/web/vercel.json` 已經指定 Singapore(`sin1`),和資料庫同一區,不用在後台改。(不指定的話預設在美國,每一頁、每張照片都要繞過去。)
6. 部署後實測一次:登入、新增一場、上傳照片、拍一張票券。Gemini 只在本機用替身測過。

改了環境變數要 **Redeploy** 才生效;瀏覽器可能還留著舊頁面,重新整理或重新登入一次。

遇到問題時看 Vercel 的 Logs:

- **編輯頁沒有「票根照片」**:`S3_*` 四個變數有沒有都填(空值等於沒填)、有沒有 Redeploy。
- **「照片上傳失敗 AccessDenied」**:`S3_BUCKET` 和 bucket 名稱要一字不差(token 限定 bucket 時,名稱不對回的是這個而不是「找不到」);
  token 的權限要是 Object Read & Write;`S3_ENDPOINT` 結尾不帶 bucket 名稱。
- **「照片上傳失敗 InvalidAccessKeyId / SignatureDoesNotMatch」**:金鑰要用 token 頁面上 S3 用的那一組,不是 Token value。
- **一整排 `SECURITY WARNING: The SSL modes …`**:資料庫驅動的提醒,不是錯誤,不影響運作。

之後每次 schema 有變(`packages/db/migrations/` 多了檔案),**在 push 或 merge 到 `main` 之前,先對正式資料庫跑第 2 步的 `migrate` 指令**
(PowerShell 一樣要先設變數、做完清掉)。Vercel 接上 repo 之後,push 到 `main` 就會自動部署;
新程式會讀新欄位,先 push 才套 migration 的話,中間這段時間頁面會壞。

- 要在**含有新 migration 的那份程式**上跑:用分支開發時先切到那個分支,不然指令找不到新檔案、照樣顯示成功,其實什麼都沒套。
- 「先套再部署」只適用於**新增**欄位或資料表。要刪除或改名欄位時,先套會讓還在線上的舊程式壞掉,
  得分兩次:先部署不再用那個欄位的程式,再套刪除的 migration。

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
