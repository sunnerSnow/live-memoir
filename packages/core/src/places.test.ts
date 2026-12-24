import { describe, expect, it } from "vitest";
import {
  COUNTRY_CODES, NO_PLACES, PLACE_OTHER, PLACE_CITY_MAX_LENGTH, countryLabel, countryOfCity, groupPlaces, isCountryCode, mergeScan, parsePlaceInput,
  placeCities, placeStart, placeValues, placeVenues, placeWithCity, placeWithCountry, settleCountry, showCountry, type Places,
} from "./places";

describe("parsePlaceInput", () => {
  it("城市或城市加場館;頭尾和多餘的空白整理掉", () => {
    expect(parsePlaceInput({ country: "TW", city: " 台北 ", venue: "" })).toEqual({ ok: true, value: { country: "TW", city: "台北", venue: "" } });
    expect(parsePlaceInput({ country: "JP", city: "東京", venue: " Zepp   Haneda " })).toEqual({ ok: true, value: { country: "JP", city: "東京", venue: "Zepp Haneda" } });
  });
  it("國家不認得、沒填城市、太長都擋下", () => {
    expect(parsePlaceInput({ country: "US", city: "紐約" }).ok).toBe(false);
    expect(parsePlaceInput({ country: "TW", city: "  " }).ok).toBe(false);
    expect(parsePlaceInput({ country: "TW", city: "字".repeat(PLACE_CITY_MAX_LENGTH + 1) }).ok).toBe(false);
    expect(parsePlaceInput({ country: "TW", city: "台北", venue: "字".repeat(81) }).ok).toBe(false);
    expect(parsePlaceInput({ country: "TW", city: 3 }).ok).toBe(false);
  });
});

describe("groupPlaces", () => {
  it("照加入的順序整理成國家 → 城市 → 場館;重複的和國家不認得的略過", () => {
    const places = groupPlaces([
      { country: "TW", city: "台北", venue: "" }, { country: "TW", city: "台北", venue: "台北小巨蛋" }, { country: "TW", city: "高雄", venue: "高雄巨蛋" },
      { country: "TW", city: "台北", venue: "Legacy Taipei" }, { country: "TW", city: "台北", venue: "台北小巨蛋" }, { country: "US", city: "紐約", venue: "" }, { country: "JP", city: "東京", venue: "" },
    ]);
    expect(places).toEqual({
      TW: [{ city: "台北", venues: ["台北小巨蛋", "Legacy Taipei"] }, { city: "高雄", venues: ["高雄巨蛋"] }],
      JP: [{ city: "東京", venues: [] }],
      KR: [],
    });
    expect(groupPlaces([])).toEqual(NO_PLACES);
  });
});

describe("countryOfCity", () => {
  it("認得各種寫法", () => {
    expect(countryOfCity("台北")).toBe("TW");
    expect(countryOfCity("臺北市")).toBe("TW");
    expect(countryOfCity("Tokyo")).toBe("JP");
    expect(countryOfCity("横浜")).toBe("JP");
    expect(countryOfCity("首爾")).toBe("KR");
  });
  it("清單以外但認得的城市也算", () => {
    expect(countryOfCity("花蓮")).toBe("TW");
    expect(countryOfCity("京都")).toBe("JP");
  });
  it("不認得或別的國家回空字串", () => {
    expect(countryOfCity("香港")).toBe("");
    expect(countryOfCity("某個小鎮")).toBe("");
    expect(countryOfCity("")).toBe("");
  });
});

describe("showCountry", () => {
  it("有記就用記的,即使和城市對不上", () => {
    expect(showCountry({ country: "JP", city: "台北" })).toBe("JP");
  });
  it("沒記就從城市推算", () => {
    expect(showCountry({ country: "", city: "高雄" })).toBe("TW");
    expect(showCountry({ country: "", city: "倫敦" })).toBe("");
  });
  it("不認得的代碼當作沒記", () => {
    expect(showCountry({ country: "XX", city: "東京" })).toBe("JP");
  });
});

describe("countryLabel", () => {
  it("代碼 → 名稱;其他回空字串", () => {
    expect(countryLabel("KR")).toBe("韓國");
    expect(countryLabel("")).toBe("");
    expect(countryLabel("constructor")).toBe("");
  });
});

describe("settleCountry", () => {
  it("城市認得是哪一國就以城市為準", () => {
    expect(settleCountry("TW", "東京")).toBe("JP");
    expect(settleCountry("", "臺北市")).toBe("TW");
  });
  it("認得的外國城市不記國家,即使選單停在台灣", () => {
    expect(settleCountry("TW", "香港")).toBe("");
    expect(settleCountry("JP", "London")).toBe("");
  });
  it("不認得的城市或沒填,照使用者選的", () => {
    expect(settleCountry("TW", "鹿港")).toBe("TW");
    expect(settleCountry("KR", "")).toBe("KR");
    expect(settleCountry("", "某個小鎮")).toBe("");
    expect(settleCountry("XX", "某個小鎮")).toBe("");
  });
});

describe("mergeScan", () => {
  const current = { country: "TW", city: "", venue: "", note: "先填的心得", seat: "會被蓋掉" };
  it("已經填的留著,讀到的蓋上去;空的不蓋", () => {
    expect(mergeScan(current, { seat: "A 區", title: "巡迴", venue: "" })).toEqual({ ...current, seat: "A 區", title: "巡迴" });
  });
  it("讀到台日韓的城市,國家跟著換", () => {
    expect(mergeScan(current, { city: "東京" }).country).toBe("JP");
    expect(mergeScan({ ...current, country: "" }, { city: "高雄" }).country).toBe("TW");
  });
  it("讀到別國的城市,清掉原本選的國家", () => {
    expect(mergeScan(current, { city: "香港" })).toMatchObject({ country: "", city: "香港" });
  });
  it("讀到不認得的城市,國家不動", () => {
    expect(mergeScan(current, { city: "鹿港" }).country).toBe("TW");
  });
  it("沒讀到城市,國家不動", () => {
    expect(mergeScan(current, { title: "巡迴" }).country).toBe("TW");
  });
});

describe("isCountryCode", () => {
  it("只認三個代碼", () => {
    expect(COUNTRY_CODES.every(isCountryCode)).toBe(true);
    expect(["", "tw", "台灣", "US"].some(isCountryCode)).toBe(false);
  });
});

describe("選單狀態", () => {
  const places: Places = {
    TW: [{ city: "台北", venues: ["台北小巨蛋", "Legacy Taipei"] }, { city: "高雄", venues: ["高雄巨蛋"] }, { city: "台南", venues: [] }],
    JP: [{ city: "東京", venues: ["東京巨蛋"] }, { city: "大阪", venues: ["京瓷巨蛋大阪"] }],
    KR: [],
  };
  const start = (country: string, city: string, venue: string) => placeStart({ country, city, venue }, places);
  const values = (s: ReturnType<typeof start>) => placeValues(s, places);

  it("placeStart:清單上的項目停在選單上,送出的值不變", () => {
    const s = start("TW", "台北", "台北小巨蛋");
    expect(s).toMatchObject({ country: "TW", city: "台北", venue: "台北小巨蛋" });
    expect(values(s)).toEqual({ city: "台北", venue: "台北小巨蛋" });
    expect(placeCities(s, places)).toEqual(["台北", "高雄", "台南"]);
    expect(placeVenues(s, places)).toEqual(["台北小巨蛋", "Legacy Taipei"]);
  });
  it("placeStart:清單外的城市或場館停在「其他」,字留著", () => {
    const s = start("JP", "川崎", "CLUB CITTA");
    expect(s).toMatchObject({ city: PLACE_OTHER, cityText: "川崎", venueText: "CLUB CITTA" });
    expect(values(s)).toEqual({ city: "川崎", venue: "CLUB CITTA" });
    const t = start("JP", "東京", "下北澤 SHELTER");
    expect(t).toMatchObject({ city: "東京", venue: PLACE_OTHER, venueText: "下北澤 SHELTER" });
    expect(values(t)).toEqual({ city: "東京", venue: "下北澤 SHELTER" });
  });
  it("placeStart:舊資料沒記國家從城市推算,城市寫法原樣送出", () => {
    const s = start("", "臺北市", "Legacy Taipei");
    expect(s).toMatchObject({ country: "TW", city: "台北", venue: "Legacy Taipei" });
    expect(values(s)).toEqual({ city: "臺北市", venue: "Legacy Taipei" });
  });
  it("placeStart:國家其他、或什麼都沒有", () => {
    const s = start("", "倫敦", "O2 Arena");
    expect(values(s)).toEqual({ city: "倫敦", venue: "O2 Arena" });
    expect(placeCities(s, places)).toBeNull();
    expect(placeVenues(s, places)).toBeNull();
    expect(start("TW", "", "")).toMatchObject({ country: "TW", city: "", venue: "" });
  });
  it("城市沒有常用場館時,場館用打的", () => {
    const s = start("TW", "台南", "Massive Live");
    expect(placeVenues(s, places)).toBeNull();
    expect(values(s)).toEqual({ city: "台南", venue: "Massive Live" });
  });
  it("國家還沒有常用城市時,城市和場館都用打的", () => {
    const s = start("KR", "首爾", "KSPO DOME");
    expect(placeCities(s, places)).toBeNull();
    expect(values(s)).toEqual({ city: "首爾", venue: "KSPO DOME" });
    const empty = placeStart({ country: "TW", city: "", venue: "" }, NO_PLACES);
    expect(placeValues({ ...empty, cityText: "台北", venueText: "河岸留言" }, NO_PLACES)).toEqual({ city: "台北", venue: "河岸留言" });
  });

  it("換國家:只有場館、沒有城市的舊資料,場館留著", () => {
    expect(values(placeWithCountry(start("", "", "Legacy Taipei"), "TW", places))).toEqual({ city: "", venue: "Legacy Taipei" });
  });
  it("換國家:認不出國家的城市留在「其他」,場館留著", () => {
    const s = placeWithCountry(start("", "川崎", "CLUB CITTA"), "JP", places);
    expect(s).toMatchObject({ country: "JP", city: PLACE_OTHER });
    expect(values(s)).toEqual({ city: "川崎", venue: "CLUB CITTA" });
    expect(values(placeWithCountry(s, "TW", places))).toEqual({ city: "川崎", venue: "CLUB CITTA" });
  });
  it("換國家:打的城市在新國家清單裡就選到它,場館跟著對", () => {
    const typed = { ...placeWithCountry(start("TW", "", ""), "", places), cityText: "東京", venueText: "東京巨蛋" };
    const s = placeWithCountry(typed, "JP", places);
    expect(s).toMatchObject({ city: "東京", venue: "東京巨蛋" });
    expect(values(s)).toEqual({ city: "東京", venue: "東京巨蛋" });
  });
  it("換國家:別國的城市清掉,連場館", () => {
    const s = placeWithCountry(start("JP", "東京", "東京巨蛋"), "KR", places);
    expect(s.country).toBe("KR");
    expect(values(s)).toEqual({ city: "", venue: "" });
  });
  it("換國家:換到還沒有常用城市的國家,那一國的城市留著", () => {
    const typed = { ...placeWithCountry(start("TW", "", ""), "", places), cityText: "首爾", venueText: "KSPO DOME" };
    expect(values(placeWithCountry(typed, "KR", places))).toEqual({ city: "首爾", venue: "KSPO DOME" });
  });
  it("換成其他:已選的城市和場館變成輸入框裡的字", () => {
    const s = placeWithCountry(start("TW", "高雄", "高雄巨蛋"), "", places);
    expect(s).toMatchObject({ country: "", cityText: "高雄", venueText: "高雄巨蛋" });
    expect(values(s)).toEqual({ city: "高雄", venue: "高雄巨蛋" });
  });

  it("換城市:還沒選城市時先打的場館留著", () => {
    const typed = { ...start("TW", "", ""), venueText: "Legacy Taipei" };
    expect(placeWithCity(typed, "台北", places)).toMatchObject({ city: "台北", venue: "Legacy Taipei" });
    const notInList = placeWithCity({ ...typed, venueText: "河岸留言" }, "台北", places);
    expect(notInList).toMatchObject({ venue: PLACE_OTHER, venueText: "河岸留言" });
    expect(values(notInList)).toEqual({ city: "台北", venue: "河岸留言" });
    const other = placeWithCity(typed, PLACE_OTHER, places);
    expect(values({ ...other, cityText: "宜蘭" })).toEqual({ city: "宜蘭", venue: "Legacy Taipei" });
  });
  it("換城市:從另一個城市換過來,場館清掉", () => {
    expect(values(placeWithCity(start("TW", "台北", "台北小巨蛋"), "高雄", places))).toEqual({ city: "高雄", venue: "" });
    expect(values(placeWithCity(start("JP", "東京", "下北澤 SHELTER"), "大阪", places))).toEqual({ city: "大阪", venue: "" });
  });
  it("換城市:改回還沒選,送出的城市是空的", () => {
    expect(values(placeWithCity(start("TW", "台北", ""), "", places))).toEqual({ city: "", venue: "" });
  });
});
