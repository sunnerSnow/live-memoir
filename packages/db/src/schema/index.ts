import { sql } from "drizzle-orm";
import { check, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** 小寫、去空白後的 email */
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  /**
   * scrypt 雜湊(格式見 packages/auth)。NULL 的帳號不能登入,不是無密碼後門(ADR-0002)。
   * 用 `pnpm user:password` 設定。
   */
  passwordHash: text("password_hash"),
  passwordUpdatedAt: timestamp("password_updated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * 一場演出。每一列屬於一個使用者,所有查詢與修改都必須帶 `user_id` 條件(鐵律 1)。
 *
 * 日期用 `date` 並以字串讀寫:演出日期是「那個地方的那一天」,不帶時區。
 * `status` 的值與 packages/core 的 TICKET_STATUSES 手動保持同步(db 與 core 互不依賴)。
 */
export const shows = pgTable(
  "shows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    /** 至少一組;第一組決定票根的顏色與圖樣 */
    artists: jsonb("artists").$type<string[]>().notNull(),
    title: text("title").notNull().default(""),
    venue: text("venue").notNull().default(""),
    city: text("city").notNull().default(""),
    /** 國家代碼(TW / JP / KR),其他或沒填是空字串。值與 packages/core 的 COUNTRY_CODES 手動保持同步 */
    country: text("country").notNull().default(""),
    seat: text("seat").notNull().default(""),
    note: text("note").notNull().default(""),
    /** HH:MM;沒填是空字串 */
    doorTime: text("door_time").notNull().default(""),
    startTime: text("start_time").notNull().default(""),
    /** 整數,不記幣別 */
    price: integer("price"),
    setlist: text("setlist").notNull().default(""),
    merch: text("merch").notNull().default(""),
    status: text("status", { enum: ["wish", "lottery", "bought"] }),
    saleDate: date("sale_date", { mode: "string" }),
    /** 票根照片在儲存空間裡的物件名稱;沒有照片是 NULL。照片本身不進資料庫(ADR-0005) */
    photoKey: text("photo_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("shows_user_date_idx").on(t.userId, t.date),
    check("shows_artists_nonempty", sql`jsonb_typeof(${t.artists}) = 'array' AND jsonb_array_length(${t.artists}) > 0`),
    check("shows_price_nonnegative", sql`${t.price} IS NULL OR ${t.price} >= 0`),
  ],
);

/**
 * 常用場地:每個使用者自己維護的城市與場館清單,新增/編輯場次時的下拉選單從這裡來。
 * 每一列屬於一個使用者,所有查詢與修改都必須帶 `user_id` 條件(鐵律 1)。
 *
 * 一列是一個城市(`venue` 空字串)或一個城市底下的一個場館。有場館的城市一定也有自己那一列。
 * 這份清單只用來挑選:刪掉一筆不會動到已經記下的場次。
 */
export const places = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** 國家代碼(TW / JP / KR)。值與 packages/core 的 COUNTRY_CODES 手動保持同步 */
    country: text("country").notNull(),
    city: text("city").notNull(),
    venue: text("venue").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("places_user_place_idx").on(t.userId, t.country, t.city, t.venue)],
);

/**
 * 登入嘗試(次數限制用)。存資料庫而不是記憶體:serverless 的每個實例各有各的記憶體。
 * 不論帳號存不存在都記錄,所以 `email` 不是外鍵 —— 這張表不能用來判斷哪些 email 有帳號。
 */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    ip: text("ip"),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("login_attempts_email_idx").on(t.email, t.attemptedAt),
    index("login_attempts_ip_idx").on(t.ip, t.attemptedAt),
  ],
);

/**
 * 票券辨識的用量:每個使用者每個月送去辨識了幾張(ADR-0010)。
 * 每一列屬於一個使用者,讀寫都帶 `user_id` 條件。`month` 是 `YYYY-MM`(台灣時間的月份);
 * 新的月份就是新的一列,舊的留著當紀錄。
 */
export const scanUsage = pgTable(
  "scan_usage",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.month] }),
    check("scan_usage_month_format", sql`${t.month} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check("scan_usage_count_nonnegative", sql`${t.count} >= 0`),
  ],
);
