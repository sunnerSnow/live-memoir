import "server-only";
import { parseEnv, z } from "@live-memoir/config";

/** `.env.example` 裡的範例值。repo 是公開的,所以這個字串等於人人都知道 */
const EXAMPLE_SESSION_SECRET = "dev-session-secret-change-me";

export const env = parseEnv(
  z
    .object({
      DATABASE_URL: z.string().min(1),
      SESSION_SECRET: z.string().min(16),
      NODE_ENV: z.string().optional(),
      NEXT_PHASE: z.string().optional(),
      /** 只給「在自己電腦上跑 production build 來測試」用;部署的環境不得設定 */
      ALLOW_EXAMPLE_SESSION_SECRET: z.string().optional(),
    })
    .superRefine((v, ctx) => {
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

/**
 * 「今天」用哪個時區算。演出日期不帶時區,但「去過/還沒去」與倒數天數需要一個今天;
 * 伺服器在 UTC,使用者在台灣,所以固定用台灣時間(見 docs/domain-model.md)。
 */
export const APP_TIME_ZONE = "Asia/Taipei";
