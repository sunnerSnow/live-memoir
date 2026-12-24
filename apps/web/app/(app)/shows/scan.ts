"use server";

import { SCAN_MAX_BYTES, TICKET_SCAN_PROMPT, TICKET_SCAN_SCHEMA, checkPhoto, readTicketScan, scanReplyText, type TicketScan } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";

export type ScanResult = { ok: true; values: TicketScan } | { ok: false; message: string };

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const DEFAULT_MODEL = "gemini-helium";

/**
 * 「拍票券,自動填入」:把票券照片送到 Google 的 Gemini,讀出日期、場館、座位等欄位(ADR-0006)。
 *
 * 金鑰只在這裡用,不會到瀏覽器,也不寫進 log(鐵律 4)。照片只是轉送過去,這裡不存;
 * 回來的內容由 core 的 `readTicketScan` 逐欄檢查,格式不對的丟掉 —— 而且只是填進表單,
 * 使用者核對、按下儲存後還會再過一次 `parseShowInput`。
 */
export async function scanTicket(formData: FormData): Promise<ScanResult> {
  await requireUser();
  if (!env.GEMINI_API_KEY) return { ok: false, message: "這裡沒有開放自動填入，請手動填。" };

  const file = formData.get("image");
  if (!(file instanceof File)) return { ok: false, message: "沒有收到照片，請再選一次。" };
  // 先看大小再讀進記憶體
  if (file.size > SCAN_MAX_BYTES) return { ok: false, message: "照片太大了，請換一張。" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkPhoto(bytes, SCAN_MAX_BYTES);
  if (!check.ok) return { ok: false, message: `${check.error}。` };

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
    return { ok: false, message: "辨識等太久或連不上，請再試一次，或直接手動填。" };
  }

  if (!response.ok) {
    // 只記狀態碼:回應內文可能帶著請求的片段
    console.error("票券辨識失敗", response.status);
    if (response.status === 429) return { ok: false, message: "辨識的用量到上限了，晚一點再試，或直接手動填。" };
    if (response.status === 401 || response.status === 403) return { ok: false, message: "辨識用的金鑰不能用，請告訴管理者。這次先手動填。" };
    return { ok: false, message: "這張照片沒有讀成功，請手動填。" };
  }

  const values = readTicketScan(scanReplyText(await response.json().catch(() => null)));
  if (Object.keys(values).length === 0) return { ok: false, message: "票面上讀不到可以用的資訊，請手動填。" };
  return { ok: true, values };
}
