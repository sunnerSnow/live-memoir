/**
 * 票根照片的規則(純函式)。照片在瀏覽器先縮小成 JPEG 才上傳,伺服器只收 JPEG:
 * 格式只有一種,存的、送出去的都不用猜型別。
 */

/** 上傳上限。縮到長邊 1000px 的 JPEG 通常在 300KB 以下,這個數字留了很多餘裕 */
export const PHOTO_MAX_BYTES = 1_500_000;
/** 送去辨識的票券照片上限(長邊 1600px,比票根照片大,字才讀得清楚) */
export const SCAN_MAX_BYTES = 3_000_000;

/** 開頭是不是 JPEG 的檔頭。只看檔頭:檔名和瀏覽器報的型別都是使用者可以改的 */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export type PhotoCheck = { ok: true } | { ok: false; error: string };

export function checkPhoto(bytes: Uint8Array, maxBytes: number = PHOTO_MAX_BYTES): PhotoCheck {
  if (bytes.length === 0) return { ok: false, error: "照片是空的，請重新選一張" };
  if (bytes.length > maxBytes) return { ok: false, error: "照片太大了，請換一張" };
  if (!isJpeg(bytes)) return { ok: false, error: "這個檔案不是可以用的照片，請換一張" };
  return { ok: true };
}

/**
 * 照片的網址。照片不公開,由 `/shows/[id]/photo` 驗過身分才送出;
 * `v` 取物件名稱的尾巴,換照片網址就跟著變,瀏覽器的快取才不會顯示舊的。
 */
export function photoPath(show: { id: string; photoKey: string | null }): string | null {
  if (!show.photoKey) return null;
  const version = show.photoKey.replace(/\.[a-z]+$/, "").slice(-12).replace(/[^0-9a-z]/gi, "");
  return `/shows/${show.id}/photo?v=${version}`;
}
