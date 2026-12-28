"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { COUNTRY_UNSET, PHOTO_MAX_BYTES, checkPhoto, countryInPlaces, importSummary, parseShowInput, planImport, readBackup, type ShowField } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { listPlaces } from "@/lib/places";
import { createShows, deleteShow, getShow, listShows, setShowPhoto, updateShow } from "@/lib/shows";
import { deletePhoto, newPhotoKey, photosEnabled, putPhoto } from "@/lib/storage";

/** 表單送出後的狀態:驗證沒過時把使用者填的東西原樣帶回去,不用重打 */
export type ShowFormState = {
  errors?: Partial<Record<ShowField, string>>;
  message?: string;
  values?: Record<string, string>;
};

const FIELDS = ["date", "artists", "title", "venue", "city", "country", "seat", "note", "doorTime", "startTime", "price", "setlist", "merch", "status", "saleDate"] as const;

/**
 * 把新照片放上去,換掉舊的。順序是「先上傳、再改資料庫、最後刪舊檔」:
 * 中途失敗頂多在儲存空間多留一個沒人指到的檔案,不會有場次指到不存在的照片。
 *
 * @param before 這一場目前的照片名稱(剛從資料庫讀到的)
 * @returns 有沒有換成功
 */
async function replacePhoto(userId: string, showId: string, bytes: Uint8Array, before: string | null): Promise<boolean> {
  const key = newPhotoKey(userId, showId);
  try {
    await putPhoto(key, bytes);
  } catch (e) {
    console.error("照片上傳失敗", e instanceof Error ? e.name : "unknown");
    return false;
  }
  let changed: boolean;
  try {
    changed = await setShowPhoto(userId, showId, key, before);
  } catch (e) {
    // 不知道資料庫到底改了沒(可能已經寫進去、只是回應斷了),所以新舊兩個檔案都不刪:
    // 寧可多留一個沒人用的檔案,也不要讓場次指到被刪掉的照片
    console.error("照片寫入資料庫失敗", e instanceof Error ? e.name : "unknown");
    return false;
  }
  // 沒改到(場次剛被刪掉,或照片剛被另一個請求換過):剛上傳的那張沒人用,收掉
  if (!changed) await deletePhoto(key);
  else if (before !== null) await deletePhoto(before);
  return changed;
}

type Stored = { ok: true; showId: string; done: "added" | "saved" | "nophoto" } | { ok: false; state: ShowFormState };

/**
 * 把表單送來的一場存起來(新增或更新),照片也一起處理。不轉址、不重畫,交給呼叫的 action。
 * 場次先存、照片後傳:照片沒傳成功時場次還在,`done` 會是 "nophoto"。
 */
async function storeShow(userId: string, id: string | null, formData: FormData): Promise<Stored> {
  const values: Record<string, string> = {};
  for (const key of FIELDS) {
    const v = formData.get(key);
    values[key] = typeof v === "string" ? v : "";
  }

  // 國家還沒選、但城市在這個人的常用場地裡:用清單上的國家,不用再選一次
  if (values.country === COUNTRY_UNSET) {
    const mine = countryInPlaces(await listPlaces(userId), values.city ?? "");
    if (mine !== "") values.country = mine;
  }

  const parsed = parseShowInput(values);
  if (!parsed.ok) return { ok: false, state: { errors: parsed.errors, message: "有欄位需要修正，請看紅字。", values } };

  // 沒設定儲存空間時畫面上沒有照片欄位;硬送過來的也不收
  let photo: Uint8Array | null = null;
  const file = formData.get("photo");
  if (photosEnabled() && file instanceof File && file.size > 0) {
    // 先看大小再讀進記憶體
    if (file.size > PHOTO_MAX_BYTES) return { ok: false, state: { message: "照片太大了，請換一張。", values } };
    photo = new Uint8Array(await file.arrayBuffer());
    const check = checkPhoto(photo);
    if (!check.ok) return { ok: false, state: { message: `${check.error}。`, values } };
  }

  let showId: string;
  let before: string | null = null;
  if (id === null) {
    const [created] = await createShows(userId, [parsed.value]);
    if (!created) return { ok: false, state: { message: "沒有存成功，請再試一次。", values } };
    showId = created;
  } else {
    const existing = await getShow(userId, id);
    if (!existing || !(await updateShow(userId, id, parsed.value))) return { ok: false, state: { message: "找不到這一場，可能已經被刪掉了。", values } };
    showId = id;
    before = existing.photoKey;
  }

  let done: "added" | "saved" | "nophoto" = id === null ? "added" : "saved";
  if (photo) {
    if (!(await replacePhoto(userId, showId, photo, before))) done = "nophoto";
  } else if (photosEnabled() && before !== null && formData.get("photoRemove") === "1") {
    if (await setShowPhoto(userId, showId, null, before)) await deletePhoto(before);
  }
  return { ok: true, showId, done };
}

/**
 * 新增(id 為 null)或更新一場。id 由頁面用 `.bind` 帶進來 —— 它一樣是使用者可改的輸入,所以更新時帶 user_id 條件。
 *
 * 表單可以帶一張照片(`photo`,瀏覽器已經縮成 JPEG)或要求拿掉照片(`photoRemove`)。
 */
export async function saveShow(id: string | null, _prev: ShowFormState, formData: FormData): Promise<ShowFormState> {
  const user = await requireUser();
  const stored = await storeShow(user.id, id, formData);
  if (!stored.ok) return stored.state;
  revalidatePath("/", "layout");
  redirect(`/shows/${stored.showId}?done=${stored.done}`);
}

export type BatchSaved = { ok: true; showId: string; photoSaved: boolean } | { ok: false; errors?: Partial<Record<ShowField, string>>; message: string; /** 不是這一場的內容有問題,後面的也不用送了 */ stop?: true };

/**
 * 「一次加很多張票券」的其中一場:和新增一場走同一條路(同樣的檢查、同樣的照片規則),只是不轉址,
 * 讓畫面留在清單上繼續存下一場。一次只收一場:十張照片放在同一個請求裡會超過請求大小的上限。
 */
export async function saveBatchShow(formData: FormData): Promise<BatchSaved> {
  const user = await requireUser();
  // 清單是誰的要跟現在登入的人一樣:開著清單的分頁沒動、別的分頁換了帳號時,不要把場次和照片存進另一個人的帳號
  if (formData.get("owner") !== user.id) return { ok: false, stop: true, message: "登入的帳號換了，這份清單是另一個帳號的。請重新整理這一頁。" };
  const stored = await storeShow(user.id, null, formData);
  if (!stored.ok) return { ok: false, errors: stored.state.errors, message: stored.state.message ?? "沒有存成功，請再試一次。" };
  revalidatePath("/", "layout");
  return { ok: true, showId: stored.showId, photoSaved: stored.done !== "nophoto" };
}

export async function removeShow(id: string): Promise<void> {
  const user = await requireUser();
  const deleted = await deleteShow(user.id, id);
  if (deleted && deleted.photoKey !== null && photosEnabled()) await deletePhoto(deleted.photoKey);
  revalidatePath("/", "layout");
  redirect("/memoir?done=deleted");
}

/**
 * 匯入備份:加進現有的場次,不取代。哪些算重複、結果怎麼說明都在 core(planImport / importSummary)。
 * 有匯入就轉址回首頁並帶著各種場數;一場都沒匯入就把同一段說明當錯誤回傳。
 */
export async function importBackup(json: string): Promise<{ error: string } | void> {
  const user = await requireUser();

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { error: "這個檔案讀不懂。" };
  }
  const { shows: incoming, invalid, overLimit } = readBackup(data);
  const { fresh, duplicates, repeated } = planImport(await listShows(user.id), incoming);
  if (fresh.length === 0) return { error: importSummary({ imported: 0, duplicates, repeated, invalid, overLimit }) };

  await createShows(user.id, fresh);
  revalidatePath("/", "layout");
  redirect(`/memoir?imported=${fresh.length}&dup=${duplicates}&rep=${repeated}&invalid=${invalid}&over=${overLimit}`);
}
