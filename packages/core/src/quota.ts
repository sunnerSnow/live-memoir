/**
 * 票券辨識的用量規則(純函式):每個人每個月能辨識幾張、一次批次最多幾張。
 * 計數存在 web 端的 scan_usage 表;這裡只管「怎麼算」。
 */

/** 沒有設定 SCAN_MONTHLY_LIMIT 時,每個人每個月可以辨識幾張 */
export const SCAN_MONTHLY_DEFAULT = 10;

/** 「一次加很多張票券」一次最多處理幾張 */
export const SCAN_BATCH_MAX = 10;

/**
 * 設定值(環境變數的文字)換成每月上限。沒填、不是 0 以上的整數、或大得不合理時用預設值;
 * 0 是合法的,表示不開放辨識。
 */
export function scanMonthlyLimit(setting: string | undefined): number {
  if (setting === undefined || !/^\d{1,6}$/.test(setting.trim())) return SCAN_MONTHLY_DEFAULT;
  return Number(setting.trim());
}

/** 這一天屬於哪個月(`YYYY-MM`)。用量是按這個月份記的;`day` 是 `todayIn()` 給的 YYYY-MM-DD */
export function usageMonth(day: string): string {
  return day.slice(0, 7);
}

/** 這個月還能辨識幾張(不會是負的) */
export function scansLeft(limit: number, used: number): number {
  return Math.max(0, Math.trunc(limit) - Math.max(0, Math.trunc(used)));
}

/**
 * 使用者一次選了 `picked` 張,清單上已經有 `listed` 張,這個月還剩 `left` 張:
 * 這次收幾張(`take`)、其中幾張會送去辨識(`scan`,其餘的只放照片、欄位自己填)。
 * 超過一次上限的不收。
 */
export function batchPlan(picked: number, listed: number, left: number): { take: number; scan: number; dropped: number } {
  const room = Math.max(0, SCAN_BATCH_MAX - Math.max(0, listed));
  const take = Math.max(0, Math.min(picked, room));
  return { take, scan: Math.min(take, Math.max(0, left)), dropped: Math.max(0, picked - take) };
}
