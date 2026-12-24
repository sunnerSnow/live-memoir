import { describe, expect, it } from "vitest";
import {
  COUNTRY_CODES, COUNTRY_UNSET, NO_PLACES, PLACE_PRESETS, countryInPlaces, placeNames, presetCities, presetVenues, PLACE_OTHER, PLACE_CITY_MAX_LENGTH, countryLabel, countryOfCity, groupPlaces, isCountryCode, mergeScan, parsePlaceInput,
  placeCities, placeCountryValue, placeStart, placeValues, placeVenues, placeWithCity, placeWithCountry, samePlaceCity, settleCountry, showCountry, type Places,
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

describe("國家還沒選(新增一場)", () => {
  const places = groupPlaces([{ country: "TW", city: "台北", venue: "台北小巨蛋" }, { country: "JP", city: "東京", venue: "" }]);
  const start = (city: string, venue = "") => placeStart({ country: COUNTRY_UNSET, city, venue }, places);
  it("一開始停在還沒選,城市和場館用打的", () => {
    const s = start("");
    expect(s.unset).toBe(true);
    expect(placeCountryValue(s)).toBe(COUNTRY_UNSET);
    expect(placeCities(s, places)).toBeNull();
    expect(placeVenues(s, places)).toBeNull();
  });
  it("城市認不出來:維持還沒選,打的字留著", () => {
    const s = start("川崎", "某某館");
    expect(s.unset).toBe(true);
    expect(placeValues(s, places)).toEqual({ city: "川崎", venue: "某某館" });
  });
  it("城市認得就直接選到那一國;認得的外國城市是其他", () => {
    expect(placeCountryValue(start("臺北市", "台北小巨蛋"))).toBe("TW");
    expect(start("臺北市", "台北小巨蛋")).toMatchObject({ unset: false, city: "台北", venue: "台北小巨蛋" });
    expect(start("香港")).toMatchObject({ unset: false, country: "" });
  });
  it("選了國家就不再是還沒選,打好的字留著", () => {
    const s = placeWithCountry(start("川崎", "某某館"), "JP", places);
    expect(s.unset).toBe(false);
    expect(placeCountryValue(s)).toBe("JP");
    expect(placeValues(s, places)).toEqual({ city: "川崎", venue: "某某館" });
    expect(placeWithCountry(start("川崎"), "", places)).toMatchObject({ unset: false, country: "" });
  });
  it("選回還沒選不會動到狀態", () => {
    const s = placeWithCountry(start(""), "TW", places);
    expect(placeWithCountry(s, COUNTRY_UNSET, places)).toBe(s);
  });
  it("拍票券:讀到認不出的城市維持還沒選,認得的跟著城市走", () => {
    const current = { country: COUNTRY_UNSET, city: "" };
    expect(mergeScan(current, { city: "川崎" }).country).toBe(COUNTRY_UNSET);
    expect(mergeScan(current, { city: "東京" }).country).toBe("JP");
    expect(mergeScan(current, { city: "香港" }).country).toBe("");
    expect(mergeScan(current, { title: "巡迴" }).country).toBe(COUNTRY_UNSET);
  });
});

describe("samePlaceCity", () => {
  it("不同寫法算同一個城市,回清單裡原本的寫法", () => {
    expect(samePlaceCity(["台北", "高雄"], "臺北")).toBe("台北");
    expect(samePlaceCity(["台北", "高雄"], "台北市")).toBe("台北");
    expect(samePlaceCity(["臺北市"], "台北")).toBe("臺北市");
    expect(samePlaceCity(["台北"], "台北")).toBe("台北");
  });
  it("不認得的城市只把「臺」和「台」當成一樣", () => {
    expect(samePlaceCity(["鹿港"], "鹿港")).toBe("鹿港");
    expect(samePlaceCity(["台西"], "臺西")).toBe("台西");
  });
  it("清單同時有兩種寫法時,完全一樣的字優先,順序不影響", () => {
    expect(samePlaceCity(["台北", "臺北"], "臺北")).toBe("臺北");
    expect(samePlaceCity(["臺北", "台北"], "台北")).toBe("台北");
    expect(samePlaceCity(["台北", "臺北"], "台北市")).toBe("台北");
  });
  it("清單裡沒有就回 null", () => {
    expect(samePlaceCity(["台北"], "台中")).toBeNull();
    expect(samePlaceCity([], "台北")).toBeNull();
  });
});

describe("常用場地裡的城市屬於哪一國", () => {
  const places = groupPlaces([
    { country: "JP", city: "川崎", venue: "CLUB CITTA" }, { country: "TW", city: "鹿港", venue: "" },
    { country: "TW", city: "新城", venue: "" }, { country: "KR", city: "新城", venue: "" },
  ]);
  it("清單裡只有一國有就是那一國;沒有或兩國都有回空字串", () => {
    expect(countryInPlaces(places, "川崎")).toBe("JP");
    expect(countryInPlaces(places, " 鹿港 ")).toBe("TW");
    expect(countryInPlaces(places, "新城")).toBe("");
    expect(countryInPlaces(places, "大邱")).toBe("");
    expect(countryInPlaces(places, "")).toBe("");
    expect(countryInPlaces(NO_PLACES, "川崎")).toBe("");
  });
  it("國家還沒選、城市在清單裡:選單直接到那一國那個城市", () => {
    const s = placeStart({ country: COUNTRY_UNSET, city: "川崎", venue: "CLUB CITTA" }, places);
    expect(s).toMatchObject({ unset: false, country: "JP", city: "川崎", venue: "CLUB CITTA" });
    expect(placeStart({ country: COUNTRY_UNSET, city: "新城", venue: "" }, places).unset).toBe(true);
  });
  it("placeNames:所有國家的城市和場館,不重複", () => {
    expect(placeNames(places)).toEqual({ cities: ["鹿港", "新城", "川崎"], venues: ["CLUB CITTA"] });
    expect(placeNames(NO_PLACES)).toEqual({ cities: [], venues: [] });
  });
});

describe("內建清單", () => {
  it("每個城市都認得是哪一國、名字是標準寫法,城市和場館都不重複", () => {
    for (const code of COUNTRY_CODES) {
      const cities = PLACE_PRESETS[code].map((p) => p.city);
      expect(new Set(cities).size).toBe(cities.length);
      for (const place of PLACE_PRESETS[code]) {
        expect(countryOfCity(place.city)).toBe(code);
        expect(new Set(place.venues).size).toBe(place.venues.length);
        for (const v of place.venues) expect(v.length).toBeLessThanOrEqual(80);
      }
    }
  });
  it("presetCities:還沒加的才列;加過的(不同寫法也算)不列", () => {
    expect(presetCities(NO_PLACES, "TW")).toEqual(["台北", "新北", "桃園", "台中", "台南", "高雄"]);
    const mine = groupPlaces([{ country: "TW", city: "臺北市", venue: "" }, { country: "TW", city: "高雄", venue: "" }, { country: "TW", city: "鹿港", venue: "" }]);
    expect(presetCities(mine, "TW")).toEqual(["新北", "桃園", "台中", "台南"]);
    expect(presetCities(mine, "KR")).toEqual(["首爾", "仁川", "高陽", "釜山"]);
  });
  it("presetVenues:那個城市內建的場館,扣掉已經加的;內建沒有的城市是空的", () => {
    const mine = groupPlaces([{ country: "TW", city: "高雄", venue: "高雄巨蛋" }, { country: "TW", city: "高雄", venue: "駁二" }, { country: "TW", city: "鹿港", venue: "" }]);
    expect(presetVenues(mine, "TW", "高雄")).toEqual(["高雄國家體育場", "高雄流行音樂中心"]);
    expect(presetVenues(mine, "TW", "鹿港")).toEqual([]);
    expect(presetVenues(NO_PLACES, "TW", "台南")).toEqual([]);
    expect(presetVenues(NO_PLACES, "JP", "神戶")).toEqual(["神戶 World 紀念館"]);
  });
});

describe("選單的「其他」不是名稱", () => {
  it("parsePlaceInput 擋下 PLACE_OTHER", () => {
    expect(parsePlaceInput({ country: "TW", city: PLACE_OTHER, venue: "" })).toEqual({ ok: false, error: "請填城市名稱" });
    expect(parsePlaceInput({ country: "TW", city: "台北", venue: PLACE_OTHER })).toEqual({ ok: false, error: "請填場館名稱" });
  });
});

describe("清單同時有「台北」和「臺北」(早期的資料)", () => {
  const both = groupPlaces([
    { country: "TW", city: "台北", venue: "台北小巨蛋" }, { country: "TW", city: "臺北", venue: "台北大巨蛋" },
  ]);
  it("可以挑的場館各算各的", () => {
    expect(presetVenues(both, "TW", "台北")).not.toContain("台北小巨蛋");
    expect(presetVenues(both, "TW", "台北")).toContain("台北大巨蛋");
    expect(presetVenues(both, "TW", "臺北")).toContain("台北小巨蛋");
    expect(presetVenues(both, "TW", "臺北")).not.toContain("台北大巨蛋");
  });
  it("編輯時選單停在原本寫法的那一筆", () => {
    expect(placeStart({ country: "TW", city: "臺北", venue: "台北大巨蛋" }, both)).toMatchObject({ city: "臺北", venue: "台北大巨蛋" });
    expect(placeStart({ country: "TW", city: "台北", venue: "台北小巨蛋" }, both)).toMatchObject({ city: "台北", venue: "台北小巨蛋" });
  });
});
