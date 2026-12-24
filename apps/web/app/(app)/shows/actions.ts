"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { importSummary, parseShowInput, planImport, readBackup, type ShowField } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { createShows, deleteShow, listShows, updateShow } from "@/lib/shows";

/** 表單送出後的狀態:驗證沒過時把使用者填的東西原樣帶回去,不用重打 */
export type ShowFormState = {
  errors?: Partial<Record<ShowField, string>>;
  message?: string;
  values?: Record<string, string>;
};

const FIELDS = ["date", "artists", "title", "venue", "city", "seat", "note", "doorTime", "startTime", "price", "setlist", "merch", "status", "saleDate"] as const;

/** 新增(id 為 null)或更新一場。id 由頁面用 `.bind` 帶進來 —— 它一樣是使用者可改的輸入,所以更新時帶 user_id 條件 */
export async function saveShow(id: string | null, _prev: ShowFormState, formData: FormData): Promise<ShowFormState> {
  const user = await requireUser();

  const values: Record<string, string> = {};
  for (const key of FIELDS) {
    const v = formData.get(key);
    values[key] = typeof v === "string" ? v : "";
  }

  const parsed = parseShowInput(values);
  if (!parsed.ok) return { errors: parsed.errors, message: "有欄位需要修正，請看紅字。", values };

  let target: string;
  if (id === null) {
    const [created] = await createShows(user.id, [parsed.value]);
    if (!created) return { message: "沒有存成功，請再試一次。", values };
    target = `/shows/${created}?done=added`;
  } else {
    if (!(await updateShow(user.id, id, parsed.value))) return { message: "找不到這一場，可能已經被刪掉了。", values };
    target = `/shows/${id}?done=saved`;
  }
  revalidatePath("/", "layout");
  redirect(target);
}

export async function removeShow(id: string): Promise<void> {
  const user = await requireUser();
  await deleteShow(user.id, id);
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
