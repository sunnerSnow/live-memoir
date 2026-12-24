/**
 * 「拍票券,自動填入」:給辨識模型的指示,以及把它的回答整理成表單欄位(純函式)。
 * 呼叫模型在 apps/web(那裡才有金鑰);這裡只管「問什麼」和「回來的東西哪些能用」。
 *
 * 模型的回答是不可信的輸入:格式不對的欄位直接丟掉,不會原樣塞進表單。
 */
import { LIMITS, isIsoDay, splitArtists } from "./show";

export const TICKET_SCAN_PROMPT =
  "這是一張演唱會或活動的票券，可能是實體票的照片，也可能是電子票的截圖。請讀出票面上的資訊。" +
  "date 用 YYYY-MM-DD，民國年或日本年號請換算成西元年。artists 是演出的藝人或團體，多組用「、」分開。" +
  "title 是演出或巡迴的名稱。venue 是場館名稱。city 是場館所在城市的常用中文名稱，例如 台北、高雄、東京。" +
  "seat 是區域、排、號等座位資訊。door 是開場或入場時間，start 是開演時間，都用 24 小時制的 HH:MM。" +
  "price 是票價，只填數字。票面上讀不到的欄位就填空字串，不要猜。";

const SCAN_KEYS = ["date", "artists", "title", "venue", "city", "seat", "door", "start", "price"] as const;

/** 要模型照著回的 JSON 形狀(JSON Schema) */
export const TICKET_SCAN_SCHEMA = {
  type: "object",
  properties: Object.fromEntries(SCAN_KEYS.map((key) => [key, { type: "string" }])),
  required: [...SCAN_KEYS],
} as const;

/** 鍵名是表單欄位的名字;只放讀得到、格式也對的欄位 */
export type TicketScan = Partial<Record<"date" | "artists" | "title" | "venue" | "city" | "seat" | "doorTime" | "startTime" | "price", string>>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * 把模型回的 JSON 文字整理成表單欄位。讀不懂、不是物件、或沒有任何能用的欄位時回空物件。
 */
export function readTicketScan(replyText: string): TicketScan {
  let data: unknown;
  try {
    data = JSON.parse(replyText);
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const raw = data as Record<string, unknown>;
  // 模型偶爾會把數字欄位回成 number;其他型別一律當沒有
  const text = (key: (typeof SCAN_KEYS)[number]) => {
    const v = raw[key];
    return typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
  };

  const out: TicketScan = {};
  if (isIsoDay(text("date"))) out.date = text("date");
  const artists = splitArtists(text("artists")).filter((a) => a.length <= LIMITS.short).slice(0, LIMITS.artists);
  if (artists.length > 0) out.artists = artists.join("、");
  for (const key of ["title", "venue", "city", "seat"] as const) {
    const v = text(key);
    if (v !== "" && v.length <= LIMITS.short) out[key] = v;
  }
  if (TIME.test(text("door"))) out.doorTime = text("door");
  if (TIME.test(text("start"))) out.startTime = text("start");
  // 只取第一組數字:去掉千分位逗號後,「3,880.00」是 3880、「3880 / 2880」是 3880,不會把幾組數字接成一個
  const price = /\d+/.exec(text("price").replace(/[,，]/g, ""))?.[0] ?? "";
  if (/^\d{1,9}$/.test(price)) out.price = String(Number(price));
  return out;
}

/**
 * 從 Gemini 的回應裡取出文字。回應外層的形狀文件沒有寫死,所以幾種位置都找:
 * `output_text`、`steps[].content[]`、`outputs[]` 裡 type 是 text 的片段。
 */
export function scanReplyText(response: unknown): string {
  if (typeof response !== "object" || response === null) return "";
  const r = response as { output_text?: unknown; steps?: unknown; outputs?: unknown };
  if (typeof r.output_text === "string") return r.output_text;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const fromSteps = list(r.steps)
    .filter((s): s is { type: string; content?: unknown } => typeof s === "object" && s !== null && (s as { type?: unknown }).type === "model_output")
    .flatMap((s) => list(s.content));
  return [...fromSteps, ...list(r.outputs)]
    .map((part) => {
      const p = part as { type?: unknown; text?: unknown } | null;
      return p && p.type === "text" && typeof p.text === "string" ? p.text : "";
    })
    .join("");
}
