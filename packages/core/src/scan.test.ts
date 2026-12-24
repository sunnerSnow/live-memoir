import { describe, expect, it } from "vitest";
import { TICKET_SCAN_SCHEMA, readTicketScan, scanReplyText } from "./scan";

const reply = (fields: Record<string, unknown>) =>
  JSON.stringify({ date: "", artists: "", title: "", venue: "", city: "", seat: "", door: "", start: "", price: "", ...fields });

describe("readTicketScan", () => {
  it("完整的回答 → 表單欄位(開場、開演換成表單的欄位名)", () => {
    expect(
      readTicketScan(reply({
        date: "2025-03-08", artists: "五月天、 告五人", title: "回到那一天", venue: "高雄國家體育場", city: "高雄",
        seat: "紅 2B 區 12 排 8 號", door: "17:00", start: "19:30", price: "NT$3,880",
      })),
    ).toEqual({
      date: "2025-03-08", artists: "五月天、告五人", title: "回到那一天", venue: "高雄國家體育場", city: "高雄",
      seat: "紅 2B 區 12 排 8 號", doorTime: "17:00", startTime: "19:30", price: "3880",
    });
  });
  it("讀不到的欄位(空字串)不會出現", () => {
    expect(readTicketScan(reply({ title: "ONE MORE TIME" }))).toEqual({ title: "ONE MORE TIME" });
  });
  it("格式不對的日期、時間、票價丟掉", () => {
    expect(readTicketScan(reply({ date: "2025-02-30", door: "25:00", start: "7點半", price: "免費", venue: "Zepp" }))).toEqual({ venue: "Zepp" });
    expect(readTicketScan(reply({ date: "114/03/08" }))).toEqual({});
  });
  it("數字型別的票價也收", () => {
    expect(readTicketScan(reply({ price: 2800 }))).toEqual({ price: "2800" });
  });
  it("票價只取第一組數字,不會把小數或第二個價格接上去", () => {
    expect(readTicketScan(reply({ price: "3,880.00" }))).toEqual({ price: "3880" });
    expect(readTicketScan(reply({ price: "3880 / 2880" }))).toEqual({ price: "3880" });
    expect(readTicketScan(reply({ price: "全票 ￥8,800（税込）" }))).toEqual({ price: "8800" });
    expect(readTicketScan(reply({ price: "1234567890" }))).toEqual({});
  });
  it("太長的文字丟掉,不會塞爆欄位", () => {
    expect(readTicketScan(reply({ title: "長".repeat(201), venue: "館" }))).toEqual({ venue: "館" });
  });
  it("不是字串的欄位當作沒有", () => {
    expect(readTicketScan(reply({ title: { a: 1 }, venue: ["x"], city: null, seat: true }))).toEqual({});
  });
  it("不是 JSON、不是物件 → 空物件", () => {
    expect(readTicketScan("抱歉，我讀不出來")).toEqual({});
    expect(readTicketScan("[1,2]")).toEqual({});
    expect(readTicketScan("null")).toEqual({});
    expect(readTicketScan("")).toEqual({});
  });
});

describe("scanReplyText", () => {
  it("有 output_text 就用它", () => {
    expect(scanReplyText({ output_text: '{"a":1}' })).toBe('{"a":1}');
  });
  it("沒有的話從 steps 和 outputs 的文字片段接起來", () => {
    expect(
      scanReplyText({
        steps: [{ type: "thought", content: [{ type: "text", text: "想" }] }, { type: "model_output", content: [{ type: "text", text: '{"a"' }] }],
        outputs: [{ type: "text", text: ":1}" }, { type: "image", data: "x" }],
      }),
    ).toBe('{"a":1}');
  });
  it("形狀不對 → 空字串", () => {
    expect(scanReplyText(null)).toBe("");
    expect(scanReplyText("text")).toBe("");
    expect(scanReplyText({ steps: "x", outputs: [null, 3] })).toBe("");
  });
});

describe("TICKET_SCAN_SCHEMA", () => {
  it("九個欄位都是必填的字串", () => {
    expect(TICKET_SCAN_SCHEMA.required).toEqual(["date", "artists", "title", "venue", "city", "seat", "door", "start", "price"]);
    expect(Object.keys(TICKET_SCAN_SCHEMA.properties)).toEqual([...TICKET_SCAN_SCHEMA.required]);
  });
});
