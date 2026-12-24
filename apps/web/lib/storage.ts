import "server-only";
import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "./env";

/**
 * 票根照片的儲存空間(S3 相容:正式環境是 Cloudflare R2,本機是 docker compose 的 photos)。
 *
 * bucket 不公開。照片只從 `/shows/[id]/photo` 送出去,那裡先確認是本人的場次(鐵律 1);
 * 所以這個檔案只認物件名稱,不認使用者 —— **呼叫前要先用 lib/shows.ts 確認這個名稱屬於誰**。
 * 物件名稱一律由伺服器自己產生(見 `newPhotoKey`),不收使用者給的。
 */

let _client: S3Client | undefined;

function client(): S3Client {
  if (!env.S3_ENDPOINT || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) throw new Error("沒有設定照片的儲存空間");
  _client ??= new S3Client({
    endpoint: env.S3_ENDPOINT,
    // R2 不分區域,固定填 auto
    region: "auto",
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    // 網址用 <endpoint>/<bucket>/<key>:R2 和本機的模擬器都吃這種,不用另外設 DNS
    forcePathStyle: true,
    // 新版 SDK 預設替每個請求加檢查碼,R2 不認;只在服務要求時才加
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 2,
  });
  return _client;
}

const TIMEOUT_MS = 15_000;

/**
 * 每一次跟儲存空間講話最多等 15 秒(含重試、含讀完回應內文)。儲存空間連得上卻不回應時,
 * 不能讓「儲存中…」一直掛著:等不到就丟錯,呼叫端會當成失敗處理(畫面提示照片要再傳一次)。
 * 時間到會同時取消還在進行的請求。
 */
async function limited<T>(run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const error = new Error("儲存空間沒有回應");
      error.name = "StorageTimeout";
      reject(error);
    }, TIMEOUT_MS);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** 有沒有設定儲存空間。沒有的話畫面上不出現照片相關的按鈕 */
export function photosEnabled(): boolean {
  return env.S3_ENDPOINT !== undefined;
}

/** 新照片的物件名稱。每次上傳都是新的名稱,所以照片的網址可以放心讓瀏覽器長期快取 */
export function newPhotoKey(userId: string, showId: string): string {
  return `u/${userId}/${showId}/${crypto.randomUUID()}.jpg`;
}

export async function putPhoto(key: string, bytes: Uint8Array): Promise<void> {
  await limited((abortSignal) =>
    client().send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: bytes, ContentType: "image/jpeg" }), { abortSignal }),
  );
}

/** @returns 照片內容;物件不存在回 null */
export async function getPhoto(key: string): Promise<Uint8Array | null> {
  try {
    return await limited(async (abortSignal) => {
      const result = await client().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }), { abortSignal });
      return (await result.Body?.transformToByteArray()) ?? null;
    });
  } catch (e) {
    if (e instanceof NoSuchKey) return null;
    throw e;
  }
}

/**
 * 刪掉一張照片。失敗只記錄、不往外丟:這一步都排在資料庫改完之後,
 * 刪不掉只是儲存空間多留一個沒人指到的檔案,不該讓使用者看到「儲存失敗」。
 */
export async function deletePhoto(key: string): Promise<void> {
  try {
    await limited((abortSignal) => client().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }), { abortSignal }));
  } catch (e) {
    console.error("照片刪除失敗,儲存空間裡留下了孤兒檔", e instanceof Error ? e.name : "unknown");
  }
}
