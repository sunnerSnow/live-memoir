"use server";

import { revalidatePath } from "next/cache";
import { parsePlaceInput } from "@live-memoir/core";
import { requireUser } from "@/lib/auth";
import { addPlace, removePlace } from "@/lib/places";

export type PlaceFormState = { error?: string };

/** 加一個城市,或在城市底下加一個場館 */
export async function addPlaceAction(_prev: PlaceFormState, formData: FormData): Promise<PlaceFormState> {
  const user = await requireUser();
  const parsed = parsePlaceInput({ country: formData.get("country"), city: formData.get("city"), venue: formData.get("venue") ?? "" });
  if (!parsed.ok) return { error: parsed.error };
  // 加場館的表單一定要有場館名稱(不然等於只是重加一次城市,看起來像沒反應)
  if (formData.get("kind") === "venue" && parsed.value.venue === "") return { error: "請填場館名稱" };
  const added = await addPlace(user.id, parsed.value);
  if (added === "full") return { error: "常用場地已經滿了，先刪掉幾筆用不到的再加" };
  if (added === "exists") return { error: "這個城市已經在清單裡了" };
  revalidatePath("/places");
  return {};
}

/** 刪一筆;刪城市會連底下的場館一起刪。已經記下的場次不受影響 */
export async function removePlaceAction(id: string): Promise<void> {
  const user = await requireUser();
  await removePlace(user.id, id);
  revalidatePath("/places");
}
