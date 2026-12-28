import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addDraft, claimDraft, dropDraft, editDraft, loadDraft, type Draft } from "./draft";

const draft = (key: number, change: Partial<Draft> = {}): Draft => ({
  key, preview: "data:image/jpeg;base64,AA==", photo: new Blob(["x"], { type: "image/jpeg" }),
  values: { title: `第 ${key} 張` }, reading: false, unsure: false, ...change,
});
/** 每個測試用自己的 owner,互不干擾 */
let n = 0;
const someone = () => `owner-${++n}`;

describe("批次清單的暫存", () => {
  it("存進去的列讀得回來,照編號排", async () => {
    const me = someone();
    expect(await addDraft(me, draft(20))).toBe(true);
    expect(await addDraft(me, draft(10, { reading: true }))).toBe(true);
    const found = await loadDraft(me);
    expect(found?.map((d) => [d.key, d.values.title, d.reading])).toEqual([[10, "第 10 張", true], [20, "第 20 張", false]]);
    expect(found?.[0]?.preview).toBe("data:image/jpeg;base64,AA==");
  });

  it("每個人只讀得到自己的", async () => {
    const a = someone();
    const b = someone();
    await addDraft(a, draft(1));
    expect(await loadDraft(b)).toEqual([]);
    expect((await loadDraft(a))?.length).toBe(1);
  });

  it("改內容只動那一列", async () => {
    const me = someone();
    await addDraft(me, draft(1));
    await addDraft(me, draft(2));
    expect(await editDraft(me, 1, { values: { title: "改過" }, reading: false })).toBe("ok");
    expect((await loadDraft(me))?.map((d) => d.values.title)).toEqual(["改過", "第 2 張"]);
  });

  it("已經移除的列,改內容不會把它寫回來", async () => {
    const me = someone();
    await addDraft(me, draft(1));
    await dropDraft(me, 1);
    expect(await editDraft(me, 1, { values: { title: "晚到的修改" } })).toBe("gone");
    expect(await loadDraft(me)).toEqual([]);
  });

  it("晚到的辨識結果只填進還在等的列,不蓋掉使用者已經動手填的", async () => {
    const me = someone();
    await addDraft(me, draft(1, { reading: true }));
    await addDraft(me, draft(2, { reading: true }));
    // 第 2 張使用者已經自己填了
    await editDraft(me, 2, { values: { title: "手填的" }, reading: false });
    expect(await editDraft(me, 1, { values: { title: "讀到的" }, reading: false }, true)).toBe("ok");
    expect(await editDraft(me, 2, { values: { title: "讀到的" }, reading: false }, true)).toBe("ok");
    expect((await loadDraft(me))?.map((d) => [d.values.title, d.reading])).toEqual([["讀到的", false], ["手填的", false]]);
  });

  it("佔位:第一次拿得到,第二次是 busy,放掉之後可以再拿", async () => {
    const me = someone();
    await addDraft(me, draft(1));
    expect(await claimDraft(me, 1)).toBe("ok");
    expect(await claimDraft(me, 1)).toBe("busy");
    expect((await loadDraft(me))?.[0]?.unsure).toBe(true);
    await editDraft(me, 1, { unsure: false });
    expect(await claimDraft(me, 1)).toBe("ok");
  });

  it("兩邊同時佔同一列,只有一邊拿得到", async () => {
    const me = someone();
    await addDraft(me, draft(1));
    const both = await Promise.all([claimDraft(me, 1), claimDraft(me, 1)]);
    expect(both.sort()).toEqual(["busy", "ok"]);
  });

  it("不在暫存裡的列佔不到(gone)", async () => {
    const me = someone();
    expect(await claimDraft(me, 99)).toBe("gone");
    await addDraft(me, draft(1));
    await dropDraft(me, 1);
    expect(await claimDraft(me, 1)).toBe("gone");
  });

  it("放超過 30 天的列,下次讀的時候清掉", async () => {
    const me = someone();
    const realNow = Date.now;
    Date.now = () => realNow() - 31 * 24 * 60 * 60 * 1000;
    try {
      await addDraft(me, draft(1));
    } finally {
      Date.now = realNow;
    }
    await addDraft(me, draft(2));
    expect((await loadDraft(me))?.map((d) => d.key)).toEqual([2]);
    // 真的刪掉了,不是只有沒列出來
    expect(await claimDraft(me, 1)).toBe("gone");
  });

  it("別人放過期的也會清掉,還沒過期的不動", async () => {
    const gone = someone();
    const staying = someone();
    const me = someone();
    const realNow = Date.now;
    Date.now = () => realNow() - 31 * 24 * 60 * 60 * 1000;
    try {
      await addDraft(gone, draft(1));
    } finally {
      Date.now = realNow;
    }
    await addDraft(staying, draft(1));
    expect(await loadDraft(me)).toEqual([]);
    expect(await claimDraft(gone, 1)).toBe("gone");
    expect((await loadDraft(staying))?.length).toBe(1);
  });
});
