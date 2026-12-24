import { getCurrentUser } from "@/lib/auth";
import { getShow } from "@/lib/shows";
import { getPhoto, photosEnabled } from "@/lib/storage";

const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * 一場的票根照片。儲存空間不公開,照片只從這裡出去:先確認登入,再用 `getShow` 確認這一場是本人的,
 * 才拿它記的物件名稱去取檔(鐵律 1)。網址上的 id 是使用者輸入,物件名稱不從網址來。
 *
 * 沒登入回 404 而不是轉去登入頁:這個網址是給 `<img>` 用的,轉址過去也只是一張破圖;
 * 而且這樣不會透露「這個 id 有沒有照片」。
 *
 * 可以長期快取:每次換照片物件名稱都是新的,頁面上的網址(`?v=`)會跟著變。`private` 讓共用的代理伺服器不存。
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || !photosEnabled()) return notFound();
  const { id } = await params;
  const show = await getShow(user.id, id);
  if (!show?.photoKey) return notFound();

  let bytes: Uint8Array | null;
  try {
    bytes = await getPhoto(show.photoKey);
  } catch (e) {
    // 儲存空間壞了或沒回應:這張圖先當作沒有(票根照樣顯示色塊),不要讓請求掛著或噴出錯誤頁
    console.error("照片讀取失敗", e instanceof Error ? e.name : "unknown");
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!bytes) return notFound();
  // 複製一份成一般的 ArrayBuffer:SDK 給的型別 Response 不直接收
  return new Response(new Uint8Array(bytes), {
    headers: {
      // 上傳時驗過檔頭、存的時候固定成 JPEG,所以這裡不用猜;全站已經有 nosniff
      "Content-Type": "image/jpeg",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
