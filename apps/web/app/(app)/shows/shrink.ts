/**
 * 把使用者選的照片縮小成 JPEG(只在瀏覽器跑)。手機拍的照片動輒好幾 MB,
 * 先縮再傳:上傳快、不吃儲存空間,伺服器也只需要認 JPEG 一種格式。
 *
 * @param max 長邊最多幾 px
 * @returns `blob` 拿去上傳,`preview` 是同一張圖的 data URL(直接當 `<img src>`,不用事後釋放)
 */
export async function shrink(file: Blob, max: number, quality: number): Promise<{ blob: Blob; preview: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = canvas.getContext("2d");
    if (!g) throw new Error("這個瀏覽器不能處理圖片");
    // JPEG 沒有透明:先鋪白底,透明的 PNG 才不會變成黑底
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/jpeg", quality);
    const binary = atob(preview.slice(preview.indexOf(",") + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { blob: new Blob([bytes], { type: "image/jpeg" }), preview };
  } finally {
    URL.revokeObjectURL(url);
  }
}
