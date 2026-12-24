/**
 * 備份檔(純函式)。
 *
 * 匯入吃兩種格式:這個系統自己匯出的,以及原型(單頁 HTML 版)存在瀏覽器裡的 ——
 * 原型的欄位叫 door / start / sale,狀態是中文,票價是字串。兩種都轉成 ShowInput
 * 再走同一套 `parseShowInput` 驗證,所以匯入檔裡的任何東西都不會繞過表單的規則。
 * 原型的照片(data URL 或維基圖)這一版不匯入,見 docs/roadmap.md。
 */
import { TICKET_STATUS_LABEL, TICKET_STATUSES, parseShowInput, type ShowInput } from "./show";

export const BACKUP_MAX_SHOWS = 2000;

const STATUS_BY_LABEL = new Map<string, string>(TICKET_STATUSES.map((s) => [TICKET_STATUS_LABEL[s], s]));

/** invalid:格式不符而跳過的列數;overLimit:超過 BACKUP_MAX_SHOWS 而沒讀的列數 */
export type BackupRead = { shows: ShowInput[]; invalid: number; overLimit: number };

export function readBackup(json: unknown): BackupRead {
  const rows = Array.isArray(json) ? json : Array.isArray((json as { shows?: unknown } | null)?.shows) ? (json as { shows: unknown[] }).shows : [];
  const shows: ShowInput[] = [];
  let invalid = 0;
  for (const row of rows.slice(0, BACKUP_MAX_SHOWS)) {
    if (row === null || typeof row !== "object") {
      invalid += 1;
      continue;
    }
    const r = row as Record<string, unknown>;
    const status = typeof r.status === "string" ? (STATUS_BY_LABEL.get(r.status.trim()) ?? r.status) : "";
    const parsed = parseShowInput({
      ...r,
      doorTime: r.doorTime ?? r.door,
      startTime: r.startTime ?? r.start,
      saleDate: r.saleDate ?? r.sale,
      status,
    });
    if (parsed.ok) shows.push(parsed.value);
    else invalid += 1;
  }
  return { shows, invalid, overLimit: Math.max(0, rows.length - BACKUP_MAX_SHOWS) };
}

export function writeBackup(shows: readonly ShowInput[]): { version: 1; shows: ShowInput[] } {
  return {
    version: 1,
    shows: shows.map((s) => ({
      date: s.date, artists: [...s.artists], title: s.title, venue: s.venue, city: s.city, country: s.country, seat: s.seat, note: s.note,
      doorTime: s.doorTime, startTime: s.startTime, price: s.price, setlist: s.setlist, merch: s.merch, status: s.status, saleDate: s.saleDate,
    })),
  };
}

type ShowIdentity = Pick<ShowInput, "date" | "artists" | "title" | "startTime">;

/**
 * 兩筆紀錄算不算同一場:同一天、同一組藝人、同一個演出名稱、同一個開演時間。
 * 開演時間在裡面,是為了同一天的日場與夜場不會被併成一場。
 */
export function showIdentity(show: ShowIdentity): string {
  return JSON.stringify([show.date, show.artists, show.title, show.startTime]);
}

/** duplicates:回憶錄裡已經有的;repeated:檔案裡自己重複出現的(只匯入第一筆) */
export type ImportPlan = { fresh: ShowInput[]; duplicates: number; repeated: number };

/**
 * 決定匯入檔裡哪些場次要寫進去:已經在回憶錄裡的、以及檔案裡自己重複的都跳過,
 * 所以同一份檔案匯兩次不會變成兩倍。
 */
export function planImport(existing: readonly ShowIdentity[], incoming: readonly ShowInput[]): ImportPlan {
  const already = new Set(existing.map(showIdentity));
  const inFile = new Set<string>();
  const fresh: ShowInput[] = [];
  let duplicates = 0;
  let repeated = 0;
  for (const show of incoming) {
    const id = showIdentity(show);
    if (already.has(id)) duplicates += 1;
    else if (inFile.has(id)) repeated += 1;
    else {
      inFile.add(id);
      fresh.push(show);
    }
  }
  return { fresh, duplicates, repeated };
}

export type ImportCounts = { imported: number; duplicates: number; repeated: number; invalid: number; overLimit: number };

/**
 * 匯入結果給使用者看的一段話。**沒匯入的每一種原因都要講出來** ——
 * 使用者會依這段話決定舊資料能不能丟,所以不論有沒有匯入成功都用同一個函式。
 */
export function importSummary(c: ImportCounts): string {
  const parts: string[] = [];
  if (c.imported > 0) parts.push(`已匯入 ${c.imported} 場。`);
  else if (c.duplicates > 0) parts.push("沒有新的場次可以匯入。");
  else parts.push("檔案裡沒有可以匯入的場次。");
  if (c.duplicates > 0) parts.push(`${c.duplicates} 場已經在回憶錄裡，略過。`);
  if (c.repeated > 0) parts.push(`${c.repeated} 場在檔案裡重複出現，只算一次。`);
  if (c.invalid > 0) parts.push(`${c.invalid} 場的格式不符，沒有匯入。`);
  if (c.overLimit > 0) parts.push(`一次最多匯入 ${BACKUP_MAX_SHOWS} 場，還有 ${c.overLimit} 場沒有讀到，請把檔案分開再匯入。`);
  return parts.join("");
}
