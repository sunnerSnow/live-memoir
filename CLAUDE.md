# live-memoir — AI Agent 工作規範

現場回憶錄:記錄去過與想去的演唱會,畫成星空首頁、票根牆、地圖、月份、統計、倒數。自己和朋友用。

## 架構地圖

```
apps/web         Next.js 15(App Router)。`/` 星空首頁、`/memoir` 回憶錄、`/shows/…` 單場(`/shows/batch` 是一次加很多張票券)、`/places` 常用場地、`/account` 設定(帳號、常用場地入口、備份、改密碼、登出;每一頁的頁首都連得到;首頁的連結在標誌旁邊,因為右上角是星空的放大鈕)。
                 `/demo/…` 是不用登入的示範(寫死的資料,見鐵律 1 的例外)。
                 頁面是 Server Component,狀態放在網址上;星空首頁、回憶錄、單場頁的畫面各是一個只管畫的元件
                 (`HomeScreen`、`MemoirScreen`、`ShowScreen`),自己的頁面和示範頁共用;
                 lib/shows.ts 是唯一碰 shows 表的地方;lib/places.ts 是唯一碰 places 表的地方;
                 lib/storage.ts 是唯一碰照片儲存空間的地方;lib/scanUsage.ts 是唯一碰 scan_usage 表(票券辨識的每月用量)的地方
packages/core    業務邏輯(純函式,禁止 import 任何 IO 或 node: 模組,會被瀏覽器端 bundle)
packages/db      Drizzle schema + migrations + 建帳號指令
packages/auth    密碼雜湊(scrypt;只有 node 端會用,不可被 core 依賴)
packages/config  zod 環境變數驗證(parseEnv)
prototype/       單頁 HTML 原型,只當設計參考
```

依賴方向:apps → core / db / auth / config,db → core / auth。**core 不依賴任何東西**;
db 與 core 共用的值(票券狀態、國家代碼)手動同步。

## 鐵律

1. **每一筆場次都屬於一個使用者。** 讀、改、刪 `shows` 一律經 `apps/web/lib/shows.ts`,
   而且一律帶 `user_id` 條件(常用場地的 `places` 表也一樣,經 `apps/web/lib/places.ts`);頁面、server action、route handler 各自呼叫 `requireUser()`,
   不能只靠外層 layout 擋。網址或表單帶來的 id 是使用者輸入。
   照片路由的做法不同:它用 `getCurrentUser()`,沒登入回 404 而不是轉去登入頁(給 `<img>` 用的網址轉址沒有意義)。
   **真正不檢查登入的只有 `/demo` 底下的示範頁**(ADR-0009):它們不讀資料庫與儲存空間、不碰 `lib/shows.ts`/`lib/places.ts`/`lib/auth.ts`、
   沒有任何寫入,資料只來自 `lib/demo.ts` 裡寫死的場次(查證過的真實演出,座位與心得是虛構的,不是任何人的紀錄)。要在 `/demo` 加東西,這幾條都要繼續成立
2. 業務邏輯只寫在 `packages/core`;任何進資料庫的場次(表單、匯入)都先過 `parseShowInput`
3. 登入失敗訊息不得分辨帳號是否存在;登入次數限制不得移除;密碼一律經 `packages/auth`
   雜湊後才進 DB,`password_hash` 為 NULL 的帳號不得登入(ADR-0002)
4. 密鑰(SESSION_SECRET、儲存空間金鑰、GEMINI_API_KEY)只從環境變數讀,不得寫死、不得出現在 log、不得送到瀏覽器
5. 演出日期是 `YYYY-MM-DD` 字串,不轉成 Date;「今天」用 `todayIn(APP_TIME_ZONE)`
6. 已套用的 migration 不可修改
7. `packages/core/src/ticket.ts` 的 `hash` 不可改:改了所有既有票根的顏色與圖樣都會變
8. **票根照片不公開。** 只從 `/shows/[id]/photo` 送出,而且先用 `getShow` 確認是本人的場次;
   物件名稱由伺服器產生,不收使用者給的;只收 JPEG(core 的 `checkPhoto`)(ADR-0005)
9. 辨識模型的回答是不可信的輸入:一律經 core 的 `readTicketScan`,而且只填進表單,不直接寫資料庫(ADR-0006)。
   每次送去辨識之前都要先過 `takeScan`(每人每月的上限,ADR-0010);不得有繞過它直接呼叫辨識服務的路

## React

遵守 react-effect-guard:預設不用 useEffect。目前只有四個 Effect,都是同步 React 以外的東西、都有 cleanup:
`Sky.tsx`(回憶錄的背景星塵)與 `(home)/GalaxyDust.tsx`(首頁的星系)同步 canvas 繪圖迴圈與視窗狀態;
`memoir/MapView.tsx` 同步 Leaflet、點亮用的計時器與海岸線的下載。
`shows/batch/BatchForm.tsx` 在打開時把暫存在瀏覽器 IndexedDB 的清單讀回來(寫入都在事件處理裡)。
首頁的星星是 `<button>`,位置由伺服器用 core 的 `starLayout` 算好,不靠 Effect。星星太密時可以放大(級數是 core 的 `starZoomLevels`):放大後是瀏覽器原生的捲動視窗,捲動寫在事件處理裡,也不靠 Effect。篩選與檢視方式放在網址上,由伺服器重畫;
表單不受控,用 `useActionState`,由 `onSubmit` 自己送(不用 `<form action>`:它在動作結束後會重設表單,
驗證沒過時選單會跳回預設值);選照片、拍票券都寫在事件處理裡(辨識填入後用 key 重新掛載欄位),沒有 Effect。
一次加很多張票券(`shows/batch/BatchForm.tsx`)也一樣:逐張辨識、逐場儲存都在事件處理裡跑,清單是 state,欄位不受控。
還沒存的清單同時暫存在瀏覽器裡(`shows/batch/draft.ts`,唯一碰 IndexedDB 的地方;不進伺服器,用登入者的 id 分開)。
國家 → 城市 → 場館的下拉選單(`shows/PlaceFields.tsx`)三層互相牽動,是表單裡唯一有 state 的欄位;
狀態怎麼轉換是 core `places.ts` 的純函式(`placeStart`、`placeWithCountry`、`placeWithCity`),元件只負責顯示。
選單的選項是每個使用者自己在 `/places`(常用場地)增減的清單(ADR-0007);core 的 `PLACE_PRESETS` 只是那一頁可以挑的內建選項,表單不直接用。
打開一場的連結用 `_components/ShowLink.tsx`:被點的星星或票根會長成單場頁的票根(瀏覽器的 View Transitions,寫在 `onClick`,沒有 Effect)。
中文字體延後載入(`_components/CjkFonts.tsx`):`CjkFontFaces.tsx` 不可以從 layout 或頁面直接 import,否則會擋住第一次畫面(ADR-0008)。

## 介面文字

繁體中文,標點用全形(，。：？（）)。錯誤訊息要說怎麼改,不道歉。

## 常用指令

```bash
pnpm dev            # Next.js dev server(連 docker compose 的資料庫 port 5434、照片儲存空間 port 9094)
pnpm typecheck      # 全 workspace 型別檢查
pnpm test           # 全 workspace 測試(vitest)
pnpm build          # production build
pnpm db:generate    # schema 變更 → 產生 migration(產出的 SQL 要人工看過)
pnpm db:migrate     # 套用 migrations
pnpm user:password --email x@example.com [--name 名字]   # 建帳號或重設密碼
```

## 完成定義(DoD)

- `pnpm typecheck`、`pnpm test`、`pnpm build` 全過
- `packages/core` 新增的公開函式有單元測試
- 動到畫面:手機寬度(390px)看過,沒有橫向捲動,可點的東西至少 44px 高
- 做了新的架構判斷 → 寫進 `docs/adr/`;功能不在 `docs/roadmap.md` 當前階段內 → 先問使用者
