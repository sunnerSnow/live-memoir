"use server";

import { SCAN_MAX_BYTES, TICKET_SCAN_PROMPT, TICKET_SCAN_SCHEMA, checkPhoto, readTicketScan, scanReplyText, type TicketScan } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { env, scanEnabled } from "@/lib/env";
import { returnScan, scanLimit, takeScan } from "@/lib/scanUsage";

/**
 * `left`:這個月還能辨識幾張(有算到用量的回應才帶)。
 * `stop`:辨識服務現在不通或不收(連不上、逾時、任何錯誤狀態),批次不要再送下一張:
 * 多半接著送也一樣,而每送一張就可能多扣一次。
 */
export type ScanResult = { ok: true; values: TicketScan; left: number } | { ok: false; message: string; left?: number; stop?: true };

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const DEFAULT_MODEL = "gemini-helium";

/**
 * 「拍票券,自動填入」:把票券照片送到 Google 的 Gemini,讀出日期、場館、座位等欄位(ADR-0006)。
 *
 * 金鑰只在這裡用,不會到瀏覽器,也不寫進 log(鐵律 4)。照片只是轉送過去,這裡不存;
 * 回來的內容由 core 的 `readTicketScan` 逐欄檢查,格式不對的丟掉 —— 而且只是填進表單,
 * 使用者核對、按下儲存後還會再過一次 `parseShowInput`。
 *
 * 每個人每個月有張數上限(ADR-0010):照片檢查過、要送出去之前才算一次;
 * 對方根本沒處理(金鑰失效、對方的用量上限)會還回去,其餘不論讀不讀得到都算。
 */
export async function scanTicket(formData: FormData): Promise<ScanResult> {
  const user = await requireUser();
  if (!env.GEMINI_API_KEY || !scanEnabled()) return { ok: false, message: "這裡沒有開放自動填入，請手動填。" };

  const file = formData.get("image");
  if (!(file instanceof File)) return { ok: false, message: "沒有收到照片，請再選一次。" };
  // 先看大小再讀進記憶體
  if (file.size > SCAN_MAX_BYTES) return { ok: false, message: "照片太大了，請換一張。" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkPhoto(bytes, SCAN_MAX_BYTES);
  if (!check.ok) return { ok: false, message: `${check.error}。` };

  // 批次頁會帶著清單是誰的:開著清單的分頁沒動,但在別的分頁換了帳號,就不要算到新帳號頭上
  const owner = formData.get("owner");
  if (typeof owner === "string" && owner !== user.id) return { ok: false, stop: true, message: "登入的帳號換了，這份清單是另一個帳號的。請重新整理這一頁。" };

  const taken = await takeScan(user.id);
  if (!taken) {
    return { ok: false, left: 0, message: `這個月的辨識次數用完了（每個月 ${scanLimit()} 張），下個月 1 號重新計算。這張請手動填。` };
  }

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
      body: JSON.stringify({
        model: env.GEMINI_MODEL ?? DEFAULT_MODEL,
        // 不要對方把這次對話存起來
        store: false,
        input: [
          { type: "text", text: TICKET_SCAN_PROMPT },
          { type: "image", data: Buffer.from(bytes).toString("base64"), mime_type: "image/jpeg" },
        ],
        response_format: { type: "text", mime_type: "application/json", schema: TICKET_SCAN_SCHEMA },
      }),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch (e) {
    console.error("票券辨識連線失敗", e instanceof Error ? e.name : "unknown");
    // 這一次已經算了(對方可能做到一半)。批次不要接著送:連不上的話十張會各等三十秒、把這個月扣光
    return { ok: false, left: taken.left, stop: true, message: "辨識等太久或連不上，請手動填，或晚一點再試。" };
  }

  if (!response.ok) {
    // 只記狀態碼:回應內文可能帶著請求的片段
    console.error("票券辨識失敗", response.status);
    if (response.status === 429 || response.status === 401 || response.status === 403) {
      // 對方沒有處理這張:不算在這個人的用量裡
      await returnScan(user.id, taken);
      const message = response.status === 429 ? "辨識的用量到上限了，晚一點再試，或直接手動填。" : "辨識用的金鑰不能用，請告訴管理者。這次先手動填。";
      return { ok: false, left: taken.left + 1, stop: true, message };
    }
    // 其他錯誤(對方不通、模型找不到、金鑰或請求被拒)分不出是不是只有這一張的問題:
    // 這一張已經算了,批次不要繼續送、繼續扣
    return { ok: false, left: taken.left, stop: true, message: "辨識服務沒有讀這張照片，請手動填，晚一點再試。" };
  }

  // 標頭到了、內文沒收完(逾時、斷線):和連不上一樣,這一次算了,批次不要接著送
  const reply: unknown = await response.json().catch(() => undefined);
  if (reply === undefined) return { ok: false, left: taken.left, stop: true, message: "辨識的回應沒有收完，請手動填，或晚一點再試。" };
  const values = readTicketScan(scanReplyText(reply));
  const left = taken.left;
  if (Object.keys(values).length === 0) return { ok: false, left, message: "票面上讀不到可以用的資訊，請手動填。" };
  return { ok: true, values, left };
}
