import { describe, expect, it } from "vitest";
import { PASSWORD_MIN_LENGTH, checkPasswordChange, sessionPredatesPassword, validatePassword } from "./password";

function reject(plain: string): string {
  const r = validatePassword(plain);
  if (r.ok) throw new Error(`預期被拒但通過了:${plain}`);
  return r.error;
}

describe("validatePassword", () => {
  it("足夠長的密碼通過", () => {
    expect(validatePassword("uanalyze-2026-report")).toEqual({ ok: true });
    // 剛好 10 個中文字 —— 中文按字元數算,不因 UTF-16 被高估
    expect(validatePassword("我的報帳系統登入密碼")).toEqual({ ok: true });
  });

  it("空白或全空白被拒", () => {
    expect(reject("")).toBe("請輸入密碼");
    expect(reject("     ")).toBe("請輸入密碼");
  });

  it("太短被拒,並告知目前長度", () => {
    const err = reject("short1");
    expect(err).toContain(String(PASSWORD_MIN_LENGTH));
    expect(err).toContain("目前 6 個");
  });

  it("中文按字元數算長度,不因 UTF-16 被高估", () => {
    // 8 個中文字 = 8 個字元,仍然不足 10
    expect(reject("我的報帳系統密碼碼碼".slice(0, 8))).toContain("目前 8 個");
    // emoji 是單一字元
    expect(reject("🔐🔐🔐")).toContain("目前 3 個");
  });

  it("同一個字重複被拒", () => {
    expect(reject("aaaaaaaaaaaa")).toBe("密碼不能是同一個字重複");
  });

  it("常見弱密碼被拒(不分大小寫)", () => {
    expect(reject("password123")).toBe("這個密碼太常見，請換一個");
    expect(reject("PASSWORD123")).toBe("這個密碼太常見，請換一個");
    expect(reject("1234567890")).toBe("這個密碼太常見，請換一個");
  });

  it("開發預設值不能當密碼用", () => {
    expect(reject("dev-session-secret-change-me")).toBe("這個密碼太常見，請換一個");
  });

  it("前後空白保留,不當作誤填", () => {
    expect(validatePassword(" my long password ")).toEqual({ ok: true });
  });

  it("過長被拒", () => {
    expect(reject("a".repeat(150) + "b".repeat(60))).toContain("最多");
  });
});

describe("自己改密碼", () => {
  const ok = { current: "old-password-01", next: "new-password-02", confirm: "new-password-02" };

  it("都填對就通過", () => {
    expect(checkPasswordChange(ok)).toEqual({ ok: true });
  });

  it("沒填目前的密碼、新密碼不合規則、兩次不一樣、和舊的一樣,都擋下並說原因", () => {
    expect(checkPasswordChange({ ...ok, current: "" })).toEqual({ ok: false, error: "請輸入目前的密碼" });
    const short = checkPasswordChange({ ...ok, next: "short", confirm: "short" });
    expect(short.ok).toBe(false);
    expect(!short.ok && short.error).toContain("新密碼至少要");
    // 每一句規則的錯誤都要讀得通,不能只是在前面硬加一個「新」字
    expect(checkPasswordChange({ ...ok, next: "1234567890", confirm: "1234567890" })).toEqual({ ok: false, error: "這個新密碼太常見，請換一個" });
    expect(checkPasswordChange({ ...ok, next: " ".repeat(10), confirm: " ".repeat(10) })).toEqual({ ok: false, error: "請輸入新密碼" });
    expect(checkPasswordChange({ ...ok, next: "aaaaaaaaaaaa", confirm: "aaaaaaaaaaaa" })).toEqual({ ok: false, error: "新密碼不能是同一個字重複" });
    expect(checkPasswordChange({ ...ok, confirm: "new-password-03" })).toEqual({ ok: false, error: "兩次輸入的新密碼不一樣" });
    expect(checkPasswordChange({ current: ok.next, next: ok.next, confirm: ok.next })).toEqual({ ok: false, error: "新密碼不能和目前的一樣" });
  });
});

describe("改密碼後舊的登入失效", () => {
  const changed = new Date("2026-12-24T10:00:00.000Z");

  it("改密碼之前發的失效,同一刻與之後發的有效", () => {
    expect(sessionPredatesPassword(changed.getTime() - 1, changed)).toBe(true);
    expect(sessionPredatesPassword(changed.getTime(), changed)).toBe(false);
    expect(sessionPredatesPassword(changed.getTime() + 1, changed)).toBe(false);
  });

  it("從來沒改過密碼的帳號,憑證都有效", () => {
    expect(sessionPredatesPassword(0, null)).toBe(false);
  });
});
