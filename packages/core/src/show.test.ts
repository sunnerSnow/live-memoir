import { describe, expect, it } from "vitest";
import { isIsoDay, parseShowInput, splitArtists } from "./show";

const base = { date: "2024-02-24", artists: "潮間帶" };

describe("isIsoDay", () => {
  it("只收真的存在的日期", () => {
    expect(isIsoDay("2024-02-29")).toBe(true);
    expect(isIsoDay("2023-02-29")).toBe(false);
    expect(isIsoDay("2024-13-01")).toBe(false);
    expect(isIsoDay("2024-2-4")).toBe(false);
    expect(isIsoDay("")).toBe(false);
  });
});

describe("splitArtists", () => {
  it("各種分隔符號都切得開,去空白與重複", () => {
    expect(splitArtists(" 潮間帶、Night Ferry ； 潮間帶，白晝電台 ")).toEqual(["潮間帶", "Night Ferry", "白晝電台"]);
    expect(splitArtists("AC/DC、Tyler, the Creator")).toEqual(["AC/DC", "Tyler, the Creator"]);
    expect(splitArtists(" 、 ")).toEqual([]);
  });
});

describe("parseShowInput", () => {
  it("只有日期與藝人也可以", () => {
    const r = parseShowInput(base);
    expect(r.ok && r.value).toMatchObject({ date: "2024-02-24", artists: ["潮間帶"], title: "", price: null, status: null, saleDate: null });
  });

  it("缺日期或藝人會說是哪一欄", () => {
    const r = parseShowInput({ date: "", artists: " " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["artists", "date"]);
  });

  it("票價去掉幣別符號與逗號", () => {
    const r = parseShowInput({ ...base, price: "NT$2,850" });
    expect(r.ok && r.value.price).toBe(2850);
    expect(parseShowInput({ ...base, price: "兩千" }).ok).toBe(false);
    expect(parseShowInput({ ...base, price: "-5" }).ok).toBe(false);
  });

  it("時間、狀態、開賣日格式不對就擋下", () => {
    expect(parseShowInput({ ...base, doorTime: "25:00" }).ok).toBe(false);
    expect(parseShowInput({ ...base, status: "sold" }).ok).toBe(false);
    expect(parseShowInput({ ...base, saleDate: "2024-02-31" }).ok).toBe(false);
    const ok = parseShowInput({ ...base, doorTime: "18:00", startTime: "19:30", status: "bought", saleDate: "2024-01-05" });
    expect(ok.ok && ok.value).toMatchObject({ doorTime: "18:00", startTime: "19:30", status: "bought", saleDate: "2024-01-05" });
  });

  it("太長的內容擋下,不是靜靜截斷", () => {
    expect(parseShowInput({ ...base, title: "長".repeat(201) }).ok).toBe(false);
    expect(parseShowInput({ ...base, setlist: "歌\n".repeat(5000) }).ok).toBe(false);
  });

  it("歌單的換行統一成 \\n", () => {
    const r = parseShowInput({ ...base, setlist: "A\r\nB\rC" });
    expect(r.ok && r.value.setlist).toBe("A\nB\nC");
  });

  it("不是字串的值當成沒填", () => {
    const r = parseShowInput({ ...base, title: 5, note: null, venue: { a: 1 } });
    expect(r.ok && r.value).toMatchObject({ title: "", note: "", venue: "" });
  });
});

describe("國家", () => {
  it("認得的代碼收下;沒有這個鍵或空字串是沒填", () => {
    const tw = parseShowInput({ ...base, country: "TW" });
    expect(tw.ok && tw.value.country).toBe("TW");
    const none = parseShowInput(base);
    expect(none.ok && none.value.country).toBe("");
    const blank = parseShowInput({ ...base, country: " " });
    expect(blank.ok && blank.value.country).toBe("");
  });
  it("存進去的國家和城市對齊:城市說了算,外國城市不記國家", () => {
    const jp = parseShowInput({ ...base, country: "TW", city: "東京" });
    expect(jp.ok && jp.value.country).toBe("JP");
    const hk = parseShowInput({ ...base, country: "TW", city: "香港" });
    expect(hk.ok && hk.value.country).toBe("");
    const town = parseShowInput({ ...base, country: "TW", city: "鹿港" });
    expect(town.ok && town.value.country).toBe("TW");
    const old = parseShowInput({ ...base, city: "臺北市" });
    expect(old.ok && old.value).toMatchObject({ country: "TW", city: "臺北市" });
  });
  it("表單上國家還沒選:城市認得或沒填就過,認不出來要使用者選", () => {
    const tw = parseShowInput({ ...base, country: "unset", city: "台北" });
    expect(tw.ok && tw.value.country).toBe("TW");
    const hk = parseShowInput({ ...base, country: "unset", city: "香港" });
    expect(hk.ok && hk.value.country).toBe("");
    const blank = parseShowInput({ ...base, country: "unset" });
    expect(blank.ok && blank.value.country).toBe("");
    const unknown = parseShowInput({ ...base, country: "unset", city: "川崎" });
    expect(!unknown.ok && unknown.errors.country).toBe("請選國家；不在台灣、日本、韓國就選「其他」");
  });
  it("不認得的代碼擋下", () => {
    const r = parseShowInput({ ...base, country: "台灣" });
    expect(!r.ok && r.errors.country).toBe("國家不正確，請重新選一次");
  });
});
