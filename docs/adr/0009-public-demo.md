# ADR-0009:不用登入的示範(`/demo`)

日期:2026-12-28
狀態:已採用

## 背景

整個站都在登入後面,而且沒有註冊(帳號由管理者用指令建)。沒有帳號的人打開網站只看得到登入表單,
不知道這是什麼,也沒辦法給別人看。

## 決定

- 加一組不用登入的頁面:`/demo`(星空首頁)、`/demo/memoir`(回憶錄的五種檢視)、`/demo/shows/[id]`(單場)。
  登入頁有連結過去。
- 這是鐵律 1「每一頁各自呼叫 `requireUser()`」的**唯一一組例外**,成立的條件是:
  - 示範頁不讀資料庫、不讀儲存空間、不呼叫 `lib/shows.ts`、`lib/places.ts`、`lib/auth.ts`;
  - 資料只來自 `apps/web/lib/demo.ts` 裡寫死的場次,**不是任何人的紀錄**,沒有照片;
  - 沒有任何寫入:沒有 server action、沒有新增/編輯/刪除/匯入/匯出。
  之後要在 `/demo` 底下加東西,這三條都要繼續成立;做不到就不該放在 `/demo`。
- 畫面不另外做一份:星空首頁、回憶錄、單場頁各抽出一個只管畫的元件(`HomeScreen`、`MemoirScreen`、`ShowScreen`),
  自己的頁面和示範頁各自把場次交進去。連結前面那一段用 `base` 傳("" 或 "/demo")。
- 示範裡的演出用**真實的藝人與真的辦過(或已公布)的場次**(使用者的決定,2026-12-28):Mr.Children、BIGBANG、米津玄師、SEVENTEEN、YOASOBI。
  - 藝人、演出名稱、日期、場館每一場都查證過(下面的來源);查不到確切日期與場館的不放。
  - 不寫歌單、票價這類會被當成事實的內容;座位與心得是虛構的,頁面上說明。
  - 只用文字:不放藝人照片、官方視覺或標誌;票根是依名字自動畫的色塊,頁尾原本就寫「不是官方視覺,也不是入場憑證」。
  - 「計畫」放的是已公布的未來場次,日期過了就變成去過的(星空首頁和回憶錄每次請求都重算今天;單場頁用不到今天);那之後「計畫」會顯示「示範裡目前沒有還沒到的場次」,有新公布的再補一場。
  - 示範的單場頁沒有「存成圖片」:圖帶不走「這是示範」的說明,真實藝人加虛構座位的票根圖轉傳後會像真的紀錄。
- 示範內頁最上面固定有一句說明(這是示範、資料是虛構的、不能修改)。

## 後果

- 示範資料是手寫的,`apps/web/lib/demo.test.ts` 檢查日期格式、已給出去的 id 仍指到同一場、城市在地圖上找得到、沒有歌單票價(apps/web 的第一個測試)。列印時「這是示範」的說明會保留,票根牆的每一張票根下面也各帶一行(說明本身只印在第一頁)。

- 改星空首頁、回憶錄、單場頁的畫面時,改的是 `*Screen`,示範會一起變;頁面檔只剩「是誰、拿哪些場次、哪些按鈕」。
- 示範頁照樣不讓搜尋引擎收錄(全站的 `robots` 設定沒有改)。要公開宣傳時再決定。
- 用了真實藝人的名字:這一頁要公開宣傳(或開放搜尋引擎收錄)之前,要再看一次有沒有讓人誤會成官方或合作的地方。

## 場次的查證來源(2026-12-28 查)

- Mr.Children「重力と呼吸」台北小巨蛋 2019-02-01/02:nownews.com/news/3212288、livefans.jp/groups/134164
- Mr.Children「半世紀へのエントランス」東京巨蛋 2022-05-10、日產體育場 06-11、YANMAR STADIUM NAGAI 06-19:realsound.jp/2022/06/post-1056822.html、livefans.jp/groups/187653
- BIGBANG [MADE] 首爾 2015-04-25、終場 2016-03-06:en.wikipedia.org/wiki/Made_World_Tour、koreatimes.co.kr(2016-03-07);台北小巨蛋 2015-09-24~27:marieclaire.com.tw/entertainment/news/19549
- BIGBANG 0.TO.10 FINAL 高尺天空巨蛋 2017-01-07、LAST DANCE 2017-12-31:en.wikipedia.org/wiki/0.TO.10、en.wikipedia.org/wiki/Last_Dance_Tour、tenasia.co.kr/article/2017123134374
- 米津玄師 JUNK 東京巨蛋 2025-02-27、台北小巨蛋 03-15/16、INSPIRE Arena 03-23:realsound.jp/2025/03/post-1943934.html、realsound.jp/2025/05/post-2008047.html、4gamers.com.tw/news/detail/66652
- SEVENTEEN FOLLOW 高尺 2023-07-21、FOLLOW AGAIN 仁川 2024-03-30:nme.com/news/music/seventeen-follow-tour-tickets-dates-venues-3496414;RIGHT HERE 高陽 2024-10-12:v.daum.net/v/20240806183112692
- YOASOBI 首爾 2023-12-16、Zepp New Taipei 2024-01-21:en.wikipedia.org/wiki/Yoasobi_Asia_Tour_2023–2024、4gamers.com.tw/news/detail/60445;超現実 京瓷巨蛋 2024-10-26、東京巨蛋 11-09:realsound.jp/2024/08/post-1764114.html;台北小巨蛋 2025-02-08、台北大巨蛋 2027-01-09:news.tvbs.com.tw/entertainment/jk-pop/3060512
