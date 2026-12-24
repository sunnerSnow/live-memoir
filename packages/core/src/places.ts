/**
 * 國家,以及新增/編輯場次時國家 → 城市 → 場館三層選單的規則(純函式)。
 *
 * 國家固定三個;城市和場館的清單是每個使用者自己在「常用場地」維護的(存在 places 表,由 web 端讀出來傳進這裡)。
 * 清單以外的城市和場館照樣可以自己填。
 */
import { cityName, geoOf } from "./city";

/** 存進資料庫的是代碼;空字串 = 其他國家或沒填。值與 packages/db 的 schema 手動保持同步 */
export const COUNTRY_CODES = ["TW", "JP", "KR"] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];

export const COUNTRY_LABEL: Record<CountryCode, string> = { TW: "台灣", JP: "日本", KR: "韓國" };

export function isCountryCode(v: string): v is CountryCode {
  return (COUNTRY_CODES as readonly string[]).includes(v);
}

/** 一個使用者的常用場地:每個國家底下有哪些城市,每個城市底下有哪些場館 */
export type Places = Record<CountryCode, readonly { city: string; venues: readonly string[] }[]>;

export const NO_PLACES: Places = { TW: [], JP: [], KR: [] };

/** 常用場地一個人最多幾筆(城市和場館各算一筆);只是防止清單被灌爆 */
export const PLACE_MAX = 300;
export const PLACE_CITY_MAX_LENGTH = 40;
export const PLACE_VENUE_MAX_LENGTH = 80;

export type PlaceInput = { country: CountryCode; city: string; venue: string };

/** 檢查要加進常用場地的一筆。`venue` 空字串 = 只加城市 */
export function parsePlaceInput(raw: { country?: unknown; city?: unknown; venue?: unknown }): { ok: true; value: PlaceInput } | { ok: false; error: string } {
  const text = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
  const country = text(raw.country);
  const city = text(raw.city);
  const venue = text(raw.venue);
  if (!isCountryCode(country)) return { ok: false, error: "國家不正確，請重新整理頁面再試" };
  if (city === "") return { ok: false, error: "請填城市名稱" };
  if (city.length > PLACE_CITY_MAX_LENGTH) return { ok: false, error: `城市名稱最多 ${PLACE_CITY_MAX_LENGTH} 個字` };
  if (venue.length > PLACE_VENUE_MAX_LENGTH) return { ok: false, error: `場館名稱最多 ${PLACE_VENUE_MAX_LENGTH} 個字` };
  return { ok: true, value: { country, city, venue } };
}

/**
 * 把 places 表的列整理成選單用的樣子,順序照傳進來的順序(加入的先後)。
 * 一列是一個城市(venue 空字串)或一個場館;國家不認得的列略過。
 */
export function groupPlaces(rows: readonly { country: string; city: string; venue: string }[]): Places {
  const out: Record<CountryCode, { city: string; venues: string[] }[]> = { TW: [], JP: [], KR: [] };
  for (const row of rows) {
    if (!isCountryCode(row.country) || row.city === "") continue;
    let place = out[row.country].find((p) => p.city === row.city);
    if (!place) out[row.country].push((place = { city: row.city, venues: [] }));
    if (row.venue !== "" && !place.venues.includes(row.venue)) place.venues.push(row.venue);
  }
  return out;
}

/** 認得是哪一國的城市。舊資料沒有記國家、或拍票券讀到城市時,靠這份推算國家;和使用者的常用場地無關 */
const KNOWN_CITIES: Record<CountryCode, readonly string[]> = {
  TW: ["台北", "新北", "桃園", "台中", "台南", "高雄", "新竹", "基隆", "宜蘭", "花蓮", "屏東", "嘉義", "台東", "彰化", "苗栗", "南投", "雲林", "澎湖"],
  JP: ["東京", "橫濱", "埼玉", "千葉", "大阪", "名古屋", "福岡", "札幌", "神戶", "京都", "仙台", "廣島"],
  KR: ["首爾", "仁川", "高陽", "釜山"],
};

const COUNTRY_OF_CITY = new Map<string, CountryCode>();
for (const code of COUNTRY_CODES) {
  for (const city of KNOWN_CITIES[code]) COUNTRY_OF_CITY.set(city, code);
}

/** 城市 → 國家代碼(各種寫法都認:「臺北市」「Taipei」);不認得回空字串 */
export function countryOfCity(city: string): CountryCode | "" {
  return COUNTRY_OF_CITY.get(cityName(city)) ?? "";
}

/**
 * 一場的國家:有記就用記的;沒記(這個欄位出現以前的舊資料、匯入的備份)就從城市推算。
 * 篩選和顯示都用這個,所以舊資料不用回頭補。
 */
export function showCountry(show: { country: string; city: string }): CountryCode | "" {
  return isCountryCode(show.country) ? show.country : countryOfCity(show.city);
}

/** 國家的顯示名稱;空字串(其他、沒填)回空字串 */
export function countryLabel(code: string): string {
  return isCountryCode(code) ? COUNTRY_LABEL[code] : "";
}

/**
 * 存檔前把國家和城市對齊:城市認得是哪一國,就以城市為準;城市是認得的外國城市(香港、倫敦)就不記國家;
 * 城市不認得(小地方、場地名)或沒填,才照使用者選的。
 * 這樣「國家停在預設的台灣、城市卻填了香港」不會把台灣存進去。
 */
export function settleCountry(country: string, city: string): CountryCode | "" {
  const fromCity = countryOfCity(city);
  if (fromCity !== "") return fromCity;
  if (geoOf(city) !== null) return "";
  return isCountryCode(country) ? country : "";
}

/**
 * 把「拍票券」讀到的欄位蓋到表單現有的值上:已經填的留著,讀到的蓋上去。
 * 讀到城市時國家跟著城市走(讀到香港就清掉原本選的台灣),不然選單會停在錯的國家。
 */
export function mergeScan(current: Readonly<Record<string, string>>, scanned: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const merged: Record<string, string> = { ...current };
  for (const [key, v] of Object.entries(scanned)) if (v !== undefined && v !== "") merged[key] = v;
  if (scanned.city) merged.country = settleCountry(current.country ?? "", scanned.city);
  return merged;
}

/** 選單上「其他（自己填）」這個選項的值:選了它就出現輸入框 */
export const PLACE_OTHER = "__other";

/** 表單上國家 → 城市 → 場館三層選單的狀態。轉換規則都在這個檔案(純函式),畫面只負責顯示 */
export type PlaceState = {
  country: CountryCode | "";
  /** 清單上城市的名字、PLACE_OTHER(自己填)或空字串(還沒選) */
  city: string;
  /** 自己填的城市;國家是「其他」、或這個國家還沒有常用城市時也用這個 */
  cityText: string;
  /** 選到清單上的城市時實際送出的字。通常就是城市名;編輯舊資料時保留原本的寫法(「臺北市」不會被改寫成「台北」) */
  cityOut: string;
  /** 清單上場館的名字、PLACE_OTHER 或空字串(不填) */
  venue: string;
  /** 自己填的場館;城市沒有常用場館時也用這個 */
  venueText: string;
};

/** 清單裡和這個字是同一個城市的那一筆(認各種寫法:「臺北市」找得到「台北」) */
function findCity(places: Places, country: CountryCode, city: string) {
  const name = cityName(city);
  return name === "" ? undefined : places[country].find((p) => cityName(p.city) === name);
}

/** 這個狀態下城市的清單;國家是「其他」或這個國家還沒有常用城市時沒有清單(null),城市用打的 */
export function placeCities(state: PlaceState, places: Places): readonly string[] | null {
  if (state.country === "" || places[state.country].length === 0) return null;
  return places[state.country].map((p) => p.city);
}

/** 這個狀態下場館的清單;城市還沒選、自己填、或那個城市沒有常用場館時沒有清單(null),場館用打的 */
export function placeVenues(state: PlaceState, places: Places): readonly string[] | null {
  if (state.country === "") return null;
  const venues = places[state.country].find((p) => p.city === state.city)?.venues ?? [];
  return venues.length > 0 ? venues : null;
}

/** 實際送出(存進資料庫)的城市和場館 */
export function placeValues(state: PlaceState, places: Places): { city: string; venue: string } {
  const typed = placeCities(state, places) === null || state.city === PLACE_OTHER;
  const city = typed ? state.cityText.trim() : state.city === "" ? "" : state.cityOut;
  const venue = placeVenues(state, places) === null || state.venue === PLACE_OTHER ? state.venueText.trim() : state.venue;
  return { city, venue };
}

/** 場館該停在選單的哪裡:在清單裡就選它,不在清單就停在「其他」並把字留在輸入框 */
function venueIn(venues: readonly string[] | null, text: string): Pick<PlaceState, "venue" | "venueText"> {
  const typed = text.trim();
  if (venues === null) return { venue: "", venueText: typed };
  if (venues.includes(typed)) return { venue: typed, venueText: "" };
  return typed === "" ? { venue: "", venueText: "" } : { venue: PLACE_OTHER, venueText: typed };
}

/** 把國家、城市、場館三個字放到選單上該在的位置 */
function settle(country: CountryCode | "", city: string, venue: string, places: Places): PlaceState {
  const typedCity = city.trim();
  if (country === "") return { country, city: "", cityText: typedCity, cityOut: "", venue: "", venueText: venue.trim() };
  const place = findCity(places, country, typedCity);
  if (!place) {
    return { country, city: typedCity === "" ? "" : PLACE_OTHER, cityText: typedCity, cityOut: "", venue: "", venueText: venue.trim() };
  }
  const base: PlaceState = { country, city: place.city, cityText: "", cityOut: typedCity, venue: "", venueText: "" };
  return { ...base, ...venueIn(placeVenues(base, places), venue) };
}

/**
 * 從現有的值(編輯、辨識填入、驗證沒過帶回來的)算出選單一開始的位置。
 * 國家有記就用記的,沒記(舊資料)從城市推算。
 */
export function placeStart(initial: { country: string; city: string; venue: string }, places: Places): PlaceState {
  return settle(showCountry(initial), initial.city, initial.venue, places);
}

/**
 * 換國家。已經填的城市和場館盡量留著:
 * - 城市在新國家的清單裡 → 選到它,場館也跟著對(在清單就選,不在就停在「其他」)
 * - 城市認不出是哪一國(「川崎」)、或本來就是新國家的城市 → 當成新國家的「其他」,城市和場館的字都留著
 * - 還沒填城市 → 場館的字留著
 * - 城市明明是別國的(東京換成韓國)→ 城市和場館都清掉
 */
export function placeWithCountry(state: PlaceState, next: string, places: Places): PlaceState {
  const { city, venue } = placeValues(state, places);
  if (!isCountryCode(next)) return settle("", city, venue, places);
  const known = countryOfCity(city);
  if (known !== "" && known !== next && !findCity(places, next, city)) return settle(next, "", "", places);
  return settle(next, city, venue, places);
}

/**
 * 換城市(選單上的城市、PLACE_OTHER 或空字串)。
 * 原本還沒有城市時,先打好的場館留著(在新城市的清單裡就選到它);從另一個城市換過來才清掉場館。
 */
export function placeWithCity(state: PlaceState, next: string, places: Places): PlaceState {
  const before = placeValues(state, places);
  const base: PlaceState = { ...state, city: next, cityOut: next === PLACE_OTHER ? "" : next, cityText: next === PLACE_OTHER ? state.cityText : "", venue: "", venueText: "" };
  return { ...base, ...venueIn(placeVenues(base, places), before.city === "" ? before.venue : "") };
}
