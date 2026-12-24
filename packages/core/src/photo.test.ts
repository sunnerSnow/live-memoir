import { describe, expect, it } from "vitest";
import { PHOTO_MAX_BYTES, checkPhoto, isJpeg, photoPath } from "./photo";

const jpeg = (size: number) => {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
};

describe("isJpeg", () => {
  it("認 JPEG 的檔頭", () => {
    expect(isJpeg(jpeg(100))).toBe(true);
  });
  it("PNG、文字、太短的都不算", () => {
    expect(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe(false);
    expect(isJpeg(new TextEncoder().encode("<svg onload=alert(1)>"))).toBe(false);
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false);
    expect(isJpeg(new Uint8Array())).toBe(false);
  });
});

describe("checkPhoto", () => {
  it("大小以內的 JPEG 通過", () => {
    expect(checkPhoto(jpeg(PHOTO_MAX_BYTES))).toEqual({ ok: true });
  });
  it("空的、太大的、不是 JPEG 的各有說明", () => {
    expect(checkPhoto(new Uint8Array())).toEqual({ ok: false, error: "照片是空的，請重新選一張" });
    expect(checkPhoto(jpeg(PHOTO_MAX_BYTES + 1))).toEqual({ ok: false, error: "照片太大了，請換一張" });
    expect(checkPhoto(new Uint8Array(50))).toEqual({ ok: false, error: "這個檔案不是可以用的照片，請換一張" });
  });
  it("上限可以另外給", () => {
    expect(checkPhoto(jpeg(200), 100).ok).toBe(false);
  });
});

describe("photoPath", () => {
  it("沒有照片是 null", () => {
    expect(photoPath({ id: "abc", photoKey: null })).toBeNull();
  });
  it("網址帶著物件名稱的尾巴,換照片就會變", () => {
    const a = photoPath({ id: "abc", photoKey: "u/1/abc/11111111-2222-3333-4444-555555555555.jpg" });
    const b = photoPath({ id: "abc", photoKey: "u/1/abc/11111111-2222-3333-4444-666666666666.jpg" });
    expect(a).toBe("/shows/abc/photo?v=555555555555");
    expect(b).not.toBe(a);
  });
  it("版本只留英數字,不會把奇怪的字元帶進網址", () => {
    expect(photoPath({ id: "abc", photoKey: "a&b=c/?#.jpg" })).toBe("/shows/abc/photo?v=abc");
  });
});
