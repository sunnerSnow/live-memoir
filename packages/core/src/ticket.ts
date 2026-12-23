/**
 * 票根的長相(純函式):顏色與圖樣都由藝人名字與日期算出來,所以同一場永遠長一樣,
 * 不用存任何設計資料。這是自動畫的紀念圖,不是官方視覺。
 */

/** 小而穩定的字串雜湊(0–3599)。改了演算法,所有既有票根的顏色都會變 —— 不要動。 */
export function hash(text: string): number {
  let h = 7;
  for (const ch of text) h = (h * 37 + (ch.codePointAt(0) ?? 0)) % 3600;
  return h;
}

/** 只取夜空那一段色相(青、藍、紫、桃紅),才不會跟深藍底色打架 */
export function hue(name: string): number {
  return 190 + (hash(name) % 150);
}

/** `--a` 主色、`--b` 同一段色相裡錯開的另一色 */
export function ticketColors(name: string): { a: string; b: string } {
  const h = hue(name);
  return { a: `hsl(${h} 90% 70%)`, b: `hsl(${190 + ((h - 190 + 75) % 150)} 85% 56%)` };
}

export const TICKET_VARIANTS = 5;

/** 左邊色塊的圖樣編號(0–4):同一位藝人不同場次會不一樣 */
export function ticketVariant(artist: string, date: string): number {
  return hash(artist + date.replaceAll("-", ".")) % TICKET_VARIANTS;
}

/** 票面上的大字:有演出名稱用名稱,沒有就用藝人 */
export function ticketHeadline(show: { title: string; artists: readonly string[] }): string {
  return show.title || show.artists.join("、");
}

/**
 * 標題的字級。標題不截斷,放不下就換行,字多就縮小:
 * 全形字算 1、半形字算 0.55,超過 11 縮一級、超過 22 再縮一級。
 */
export function headlineSize(headline: string): "normal" | "long" | "xlong" {
  let width = 0;
  for (const ch of headline) width += (ch.codePointAt(0) ?? 0) > 255 ? 1 : 0.55;
  return width > 22 ? "xlong" : width > 11 ? "long" : "normal";
}

/** 名字的第一個字(以字元為單位,不會把 emoji 或罕用字切一半) */
export function initial(name: string): string {
  return [...name][0] ?? "";
}
