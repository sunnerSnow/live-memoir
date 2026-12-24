/**
 * 密碼規則(純函式)。
 *
 * 放 core 是為了讓 web 的表單與 db 的 CLI 用**同一套**判斷 —— 不然 CLI 設得進去、
 * 網頁卻說不合格,或反過來。雜湊本身不在這裡(那需要 node:crypto,會弄壞瀏覽器端
 * 的編譯,見 ADR-0002 與 packages/auth)。
 *
 * 規則刻意偏「長度優先」而不是「大小寫加符號」:長度對暴力破解的貢獻遠大於
 * 字元種類,而後者只會讓人把密碼寫在便利貼上。
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

/** 常見到不能用的密碼(小寫比對)。自用工具不需要幾萬條字典,擋掉最蠢的即可。 */
const BANNED = new Set([
  "password",
  "password1",
  "password123",
  "passw0rd",
  "12345678",
  "123456789",
  "1234567890",
  "qwertyuiop",
  "iloveyou",
  "letmein123",
  "administrator",
  "dev-session-secret-change-me",
  "admin@example.com",
]);

export type PasswordCheck = { ok: true } | { ok: false; error: string };

/** 驗證密碼是否可用。錯誤訊息直接給使用者看,所以要說「怎麼改」而不只是「不行」。 */
export function validatePassword(plain: string): PasswordCheck {
  // 不 trim:前後空白是密碼的一部分。但全空白顯然是誤填
  if (plain.trim() === "") {
    return { ok: false, error: "請輸入密碼" };
  }

  // 用 Unicode 字元數而不是 UTF-16 長度:中文密碼不該被高估長度
  const length = [...plain.normalize("NFKC")].length;

  if (length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `密碼至少要 ${PASSWORD_MIN_LENGTH} 個字（目前 ${length} 個）` };
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: `密碼最多 ${PASSWORD_MAX_LENGTH} 個字` };
  }
  if (new Set([...plain]).size === 1) {
    return { ok: false, error: "密碼不能是同一個字重複" };
  }
  if (BANNED.has(plain.toLowerCase())) {
    return { ok: false, error: "這個密碼太常見，請換一個" };
  }

  return { ok: true };
}

/**
 * 使用者自己改密碼時的表單檢查(不含「目前的密碼對不對」,那要比對雜湊,在伺服器做)。
 * 先擋掉這些不用碰資料庫就知道的錯,免得白白吃掉一次輸入密碼的次數限制。
 */
export function checkPasswordChange(input: { current: string; next: string; confirm: string }): PasswordCheck {
  if (input.current === "") return { ok: false, error: "請輸入目前的密碼" };
  const rule = validatePassword(input.next);
  // 規則的句子講的是「密碼」,這裡要講清楚是「新密碼」(「請輸入新密碼」「新密碼至少要…」「這個新密碼太常見…」)
  if (!rule.ok) return { ok: false, error: rule.error.replace("密碼", "新密碼") };
  if (input.next !== input.confirm) return { ok: false, error: "兩次輸入的新密碼不一樣" };
  if (input.next.normalize("NFKC") === input.current.normalize("NFKC")) return { ok: false, error: "新密碼不能和目前的一樣" };
  return { ok: true };
}

/**
 * 這張登入憑證是不是在最後一次改密碼之前發的?是的話就該失效 ——
 * 改密碼(或管理者重設密碼)之後,其他裝置上的舊登入不能繼續用。
 * 沒改過密碼(null)就都有效;剛好同一毫秒發的算有效(改密碼當下發給自己的新憑證)。
 */
export function sessionPredatesPassword(issuedAtMs: number, passwordUpdatedAt: Date | null): boolean {
  return passwordUpdatedAt !== null && issuedAtMs < passwordUpdatedAt.getTime();
}
