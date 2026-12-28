import "server-only";
import { parseEnv, z } from "@live-memoir/config";
import { scanMonthlyLimit } from "@live-memoir/core";

/** `.env.example` 裡的範例值。repo 是公開的,所以這個字串等於人人都知道 */
const EXAMPLE_SESSION_SECRET = "dev-session-secret-change-me";

/** `.env` 裡留空的變數(`KEY=`)當作沒填 */
const blankable = (schema: z.ZodString) => z.union([z.literal("").transform(() => undefined), schema]).optional();

export const env = parseEnv(
  z
    .object({
      DATABASE_URL: z.string().min(1),
      SESSION_SECRET: z.string().min(16),
      NODE_ENV: z.string().optional(),
      NEXT_PHASE: z.string().optional(),
      /** 只給「在自己電腦上跑 production build 來測試」用;部署的環境不得設定 */
      ALLOW_EXAMPLE_SESSION_SECRET: z.string().optional(),
      /** 票根照片的儲存空間(S3 相容)。四個一起填或都不填;都不填就不開放上傳照片(ADR-0005) */
      S3_ENDPOINT: blankable(z.string().url()),
      S3_BUCKET: blankable(z.string().min(1)),
      S3_ACCESS_KEY_ID: blankable(z.string().min(1)),
      S3_SECRET_ACCESS_KEY: blankable(z.string().min(1)),
      /** 「拍票券,自動填入」的 Gemini 金鑰;不填就不顯示這個功能(ADR-0006) */
      GEMINI_API_KEY: blankable(z.string().min(1)),
      GEMINI_MODEL: blankable(z.string().regex(/^[a-z0-9.\-]+$/)),
      /** 每個人每個月可以辨識幾張票券;不填用 core 的預設值,0 = 不開放(ADR-0010) */
      SCAN_MONTHLY_LIMIT: blankable(z.string().regex(/^\d{1,6}$/)),
    })
    .superRefine((v, ctx) => {
      const s3 = [v.S3_ENDPOINT, v.S3_BUCKET, v.S3_ACCESS_KEY_ID, v.S3_SECRET_ACCESS_KEY].filter((x) => x !== undefined).length;
      if (s3 !== 0 && s3 !== 4) {
        ctx.addIssue({ code: "custom", path: ["S3_ENDPOINT"], message: "S3_ENDPOINT、S3_BUCKET、S3_ACCESS_KEY_ID、S3_SECRET_ACCESS_KEY 要四個一起填,或都不填" });
      }
      // 用範例密鑰簽的 session 任何人都偽造得出來,等於不用密碼就能登入任何帳號。
      // 開發模式與 build 階段(只是編譯,不對外服務)放行,正式執行時擋下。
      const serving = v.NODE_ENV === "production" && v.NEXT_PHASE !== "phase-production-build";
      if (serving && v.SESSION_SECRET === EXAMPLE_SESSION_SECRET && v.ALLOW_EXAMPLE_SESSION_SECRET !== "1") {
        ctx.addIssue({
          code: "custom",
          path: ["SESSION_SECRET"],
          message: "正式環境不能用 .env.example 的範例密鑰,請換成隨機值(產生方式見 .env.example)",
        });
      }
    }),
);

/** 有沒有開放辨識票券:要有金鑰,而且每月上限不是 0。沒有的話表單上不出現「拍票券,自動填入」和「一次加很多張」 */
export function scanEnabled(): boolean {
  return env.GEMINI_API_KEY !== undefined && scanMonthlyLimit(env.SCAN_MONTHLY_LIMIT) > 0;
}

/**
 * 「今天」用哪個時區算。演出日期不帶時區,但「去過/還沒去」與倒數天數需要一個今天;
 * 伺服器在 UTC,使用者在台灣,所以固定用台灣時間(見 docs/domain-model.md)。
 */
export const APP_TIME_ZONE = "Asia/Taipei";
