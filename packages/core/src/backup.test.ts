import { describe, expect, it } from "vitest";
import { BACKUP_MAX_SHOWS, importSummary, planImport, readBackup, showIdentity, writeBackup } from "./backup";

describe("備份檔", () => {
  it("讀得懂原型的格式", () => {
    const r = readBackup([
      { date: "2024-02-24", artists: ["潮間帶"], title: "滿潮 Final", door: "18:00", start: "19:30", price: "2850", status: "已買到", sale: "2024-01-05", photo: "data:image/jpeg;base64,AAAA" },
    ]);
    expect(r.invalid).toBe(0);
    expect(r.shows[0]).toMatchObject({ doorTime: "18:00", startTime: "19:30", price: 2850, status: "bought", saleDate: "2024-01-05" });
    expect(r.shows[0]).not.toHaveProperty("photo");
  });

  it("國家:匯出會帶,匯回來還在;沒有國家的舊備份從城市推算", () => {
    const first = readBackup([{ date: "2024-02-24", artists: ["A"], city: "鹿港", country: "TW" }, { date: "2024-03-01", artists: ["B"], city: "東京" }, { date: "2024-04-01", artists: ["C"] }]);
    expect(first.invalid).toBe(0);
    expect(first.shows.map((s) => s.country)).toEqual(["TW", "JP", ""]);
    const again = readBackup(JSON.parse(JSON.stringify(writeBackup(first.shows))));
    expect(again.shows).toEqual(first.shows);
  });
  it("國家代碼不認得的列算格式不符", () => {
    expect(readBackup([{ date: "2024-02-24", artists: ["A"], country: "台灣" }])).toMatchObject({ shows: [], invalid: 1 });
  });

  it("壞掉的列跳過並計數", () => {
    const r = readBackup([{ date: "2024-02-24", artists: ["A"] }, { date: "nope", artists: ["A"] }, null, "x", { date: "2024-02-24", artists: [] }]);
    expect(r.shows.length).toBe(1);
    expect(r.invalid).toBe(4);
    expect(r.overLimit).toBe(0);
  });

  it("不是備份檔就是零筆", () => {
    expect(readBackup({ hello: 1 })).toEqual({ shows: [], invalid: 0, overLimit: 0 });
    expect(readBackup(null)).toEqual({ shows: [], invalid: 0, overLimit: 0 });
  });

  it("匯出再匯入是同一份", () => {
    const first = readBackup([{ date: "2024-02-24", artists: ["潮間帶", "Night Ferry"], setlist: "退潮\n滿潮", merch: "毛巾 600", price: 2800, status: "想去" }]).shows;
    expect(readBackup(writeBackup(first)).shows).toEqual(first);
  });

  it("超過上限的列數另外計", () => {
    const rows = Array.from({ length: BACKUP_MAX_SHOWS + 3 }, (_, i) => ({ date: "2024-02-24", artists: [`A${i}`] }));
    const r = readBackup(rows);
    expect(r.shows.length).toBe(BACKUP_MAX_SHOWS);
    expect(r).toMatchObject({ invalid: 0, overLimit: 3 });
  });
});

describe("匯入去重", () => {
  const show = (extra: object = {}) => readBackup([{ date: "2024-02-24", artists: ["潮間帶"], title: "滿潮", ...extra }]).shows[0]!;

  it("同一天的日場與夜場是兩場", () => {
    expect(showIdentity(show({ start: "14:00" }))).not.toBe(showIdentity(show({ start: "19:30" })));
    expect(planImport([], [show({ start: "14:00" }), show({ start: "19:30" })]).fresh.length).toBe(2);
  });

  it("場館、座位、心得不同不算另一場", () => {
    expect(showIdentity(show({ venue: "A", seat: "1" }))).toBe(showIdentity(show({ venue: "B", note: "x" })));
  });

  it("藝人名字裡的分隔符號不會讓兩場撞在一起", () => {
    const a = { date: "2024-02-24", artists: ["A|B"], title: "", startTime: "" };
    const b = { date: "2024-02-24", artists: ["A"], title: "B", startTime: "" };
    expect(showIdentity(a)).not.toBe(showIdentity(b));
  });

  it("已經有的、檔案裡自己重複的都跳過並計數", () => {
    const plan = planImport([show()], [show(), show({ title: "退潮" }), show({ title: "退潮" })]);
    expect(plan.fresh.map((s) => s.title)).toEqual(["退潮"]);
    expect(plan).toMatchObject({ duplicates: 1, repeated: 1 });
  });

  it("空的回憶錄匯入有重複列的檔案,不說成「已經在回憶錄裡」", () => {
    const plan = planImport([], [show(), show()]);
    expect(plan).toMatchObject({ duplicates: 0, repeated: 1 });
    expect(importSummary({ imported: 1, duplicates: 0, repeated: 1, invalid: 0, overLimit: 0 })).toBe("已匯入 1 場。1 場在檔案裡重複出現，只算一次。");
  });
});

describe("匯入結果的說明", () => {
  it("沒匯入的原因每一種都講", () => {
    expect(importSummary({ imported: 47, duplicates: 0, repeated: 0, invalid: 0, overLimit: 0 })).toBe("已匯入 47 場。");
    expect(importSummary({ imported: 47, duplicates: 2, repeated: 0, invalid: 3, overLimit: 5 })).toBe(
      "已匯入 47 場。2 場已經在回憶錄裡，略過。3 場的格式不符，沒有匯入。一次最多匯入 2000 場，還有 5 場沒有讀到，請把檔案分開再匯入。",
    );
  });
  it("一場都沒匯入時也要講格式不符的場數", () => {
    expect(importSummary({ imported: 0, duplicates: 47, repeated: 0, invalid: 3, overLimit: 0 })).toBe("沒有新的場次可以匯入。47 場已經在回憶錄裡，略過。3 場的格式不符，沒有匯入。");
    expect(importSummary({ imported: 0, duplicates: 0, repeated: 0, invalid: 3, overLimit: 0 })).toBe("檔案裡沒有可以匯入的場次。3 場的格式不符，沒有匯入。");
  });
});
