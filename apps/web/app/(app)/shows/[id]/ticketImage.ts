import { dayOf, headlineSize, initial, monthOf, ticketColors, ticketHeadline, ticketVariant, yearOf, type Show } from "@live-memoir/core";

/**
 * 把票根畫成一張 PNG(只在瀏覽器跑,由「存成圖片」按鈕呼叫)。
 *
 * 畫面上的票根是 HTML 加 CSS,瀏覽器沒有「把這塊存成圖」的功能,所以這裡用 canvas 照同一套
 * 比例重畫一次:CSS 裡的 1cqw(票根寬度的 1%)在這裡就是 U。改了 globals.css 的 .tk 樣式,這裡要跟著改。
 * 和畫面的差別:標題長到放不下時,畫面上會被票根的邊切掉,圖片則把字再縮小到放得下;
 * 換行是自己算的,沒有瀏覽器的避頭尾,長標題的換行位置可能和畫面不同。
 */

export type TicketShow = Pick<Show, "date" | "artists" | "title" | "venue" | "city" | "seat"> & {
  /** 票根照片的網址(同站的 `/shows/[id]/photo`);沒有照片是 null */
  photo?: string | null;
};

const W = 1600;
const U = W / 100;
const H = 30 * U;
const MARGIN = 5 * U;
const NIGHT = "#07124f";
// 字體名稱是 next/font 產生的(每次 build 可能不同),所以畫的時候從頁面上讀,不寫死
const font = (weight: number, size: number) => `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`;

/** 英文單字整個換行,中日韓文字可以逐字換行;一個字就比一行寬時才從中間切開 */
function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const tokens = text.match(/[A-Za-z0-9\u00C0-\u024F'’\-.]+\s*|\s+|./gu) ?? [];
  const lines: string[] = [];
  let line = "";
  const push = () => { if (line.trim() !== "") lines.push(line.trimEnd()); line = ""; };
  for (const token of tokens) {
    if (g.measureText((line + token).trimEnd()).width <= width) { line += token; continue; }
    push();
    if (g.measureText(token.trimEnd()).width <= width) { line = token.trimStart(); continue; }
    for (const ch of token) {
      if (line !== "" && g.measureText(line + ch).width > width) push();
      line += ch;
    }
  }
  push();
  return lines;
}

/** 單行放不下就在尾巴加「…」(場館和座位在畫面上也是這樣) */
function clip(g: CanvasRenderingContext2D, text: string, width: number): string {
  if (g.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && g.measureText(`${chars.join("")}…`).width > width) chars.pop();
  return `${chars.join("")}…`;
}

type Corner = { x: number; y: number };

/**
 * 圓角矩形的路徑(四個角可以各自是橢圓角,順序:左上、右上、右下、左下)。
 * 不用 canvas 內建的 `roundRect`:iOS 15 以前的 Safari 沒有,會整張圖畫不出來。
 */
function roundedRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number | readonly [Corner, Corner, Corner, Corner]) {
  const same = typeof radius === "number" ? { x: radius, y: radius } : null;
  const [tl, tr, br, bl] = same ? [same, same, same, same] : (radius as readonly [Corner, Corner, Corner, Corner]);
  g.moveTo(x + tl.x, y);
  g.lineTo(x + w - tr.x, y);
  g.ellipse(x + w - tr.x, y + tr.y, tr.x, tr.y, 0, -Math.PI / 2, 0);
  g.lineTo(x + w, y + h - br.y);
  g.ellipse(x + w - br.x, y + h - br.y, br.x, br.y, 0, 0, Math.PI / 2);
  g.lineTo(x + bl.x, y + h);
  g.ellipse(x + bl.x, y + h - bl.y, bl.x, bl.y, 0, Math.PI / 2, Math.PI);
  g.lineTo(x, y + tl.y);
  g.ellipse(x + tl.x, y + tl.y, tl.x, tl.y, 0, Math.PI, Math.PI * 1.5);
  g.closePath();
}

/** 貼在色塊上的照片,對應 globals.css 的 .tk-art .ph:白邊、微微歪、等比例填滿(多的裁掉) */
function drawPhoto(g: CanvasRenderingContext2D, variant: number, img: HTMLImageElement) {
  const AW = 25 * U, AH = H;
  const w = 0.78 * AW, h = 0.76 * AH, border = 0.8 * U;
  g.save();
  g.beginPath();
  g.rect(0, 0, AW, AH);
  g.clip();
  g.translate(0.11 * AW + w / 2, 0.12 * AH + h / 2);
  g.rotate(((variant === 1 || variant === 3 ? 3.5 : -4) * Math.PI) / 180);
  g.save();
  g.shadowColor = "rgba(0,0,0,.4)";
  g.shadowBlur = 1.6 * U;
  g.shadowOffsetY = 0.5 * U;
  g.fillStyle = "#fff";
  g.beginPath();
  roundedRect(g, -w / 2, -h / 2, w, h, 0.8 * U);
  g.fill();
  g.restore();
  const iw = w - border * 2, ih = h - border * 2;
  const k = Math.max(iw / img.naturalWidth, ih / img.naturalHeight);
  const sw = iw / k, sh = ih / k;
  g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, -iw / 2, -ih / 2, iw, ih);
  g.restore();
}

/** 左邊色塊的五種圖樣,對應 globals.css 的 .tk-art.s0 到 .s4 */
function drawArt(g: CanvasRenderingContext2D, variant: number, a: string, b: string) {
  const AW = 25 * U, AH = H;
  g.save();
  g.beginPath();
  g.rect(0, 0, AW, AH);
  g.clip();
  g.fillStyle = b;
  g.fillRect(0, 0, AW, AH);
  g.fillStyle = a;
  const circle = (cx: number, cy: number, r: number) => { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); };
  if (variant === 0) {
    circle(0.85 * AW, -0.28 * AH + 0.45 * AW, 0.45 * AW);
    g.fillStyle = "#fff";
    circle(0.23 * AW, 0.88 * AH - 0.13 * AW, 0.13 * AW);
  } else if (variant === 1) {
    g.rotate(Math.PI / 4);
    for (let x = -Math.ceil(AH / (4.4 * U)) * 4.4 * U; x < AW + AH; x += 4.4 * U) g.fillRect(x, -AW - AH, 2.2 * U, 2 * (AW + AH));
  } else if (variant === 2) {
    g.beginPath(); g.moveTo(AW, AH); g.ellipse(AW, AH, 0.78 * AW, 0.78 * AH, 0, Math.PI, Math.PI * 1.5); g.fill();
    g.fillStyle = "#fff";
    g.beginPath(); g.moveTo(0, 0); g.ellipse(0, 0, 0.4 * AW, 0.4 * AH, 0, 0, Math.PI / 2); g.fill();
  } else if (variant === 3) {
    g.beginPath(); g.rect(0.08 * AW, 0.08 * AH, 0.84 * AW, 0.84 * AH); g.clip();
    const cell = 3.4 * U;
    for (let y = 0.08 * AH + cell / 2; y < AH; y += cell)
      for (let x = 0.08 * AW + cell / 2; x < AW; x += cell) circle(x, y, 0.82 * U);
  } else {
    const w = 0.92 * AW, h = 0.84 * AH;
    g.save();
    g.translate(0.3 * AW + w / 2, -0.16 * AH + h / 2);
    g.rotate((-14 * Math.PI) / 180);
    g.beginPath();
    roundedRect(g, -w / 2, -h / 2, w, h, [
      { x: 0.62 * w, y: 0.48 * h }, { x: 0.38 * w, y: 0.6 * h }, { x: 0.55 * w, y: 0.4 * h }, { x: 0.45 * w, y: 0.52 * h },
    ]);
    g.fill();
    g.restore();
    g.fillStyle = "#000";
    circle(0.21 * AW, 0.86 * AH - 0.09 * AW, 0.09 * AW);
  }
  g.restore();
}

function drawTicket(show: TicketShow, photo: HTMLImageElement | null): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("這個瀏覽器不能畫圖");
  const artist = show.artists[0] ?? "";
  const { a, b } = ticketColors(artist);
  const cut = 78 * U;

  g.save();
  g.beginPath();
  roundedRect(g, 0, 0, W, H, 3.2 * U);
  g.clip();
  g.fillStyle = a;
  g.fillRect(0, 0, W, H);
  const variant = ticketVariant(artist, show.date);
  drawArt(g, variant, a, b);

  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#000";
  g.font = font(900, 13 * U);
  g.fillText(initial(artist), 12.5 * U, H / 2 + 0.4 * U);
  if (photo) drawPhoto(g, variant, photo);

  // 右邊的日期聯
  g.fillStyle = "#fff";
  g.fillRect(cut, 0, W - cut, H);
  g.strokeStyle = NIGHT;
  g.lineWidth = 0.5 * U;
  g.setLineDash([1.5 * U, 1 * U]);
  g.beginPath(); g.moveTo(cut + 0.25 * U, 0); g.lineTo(cut + 0.25 * U, H); g.stroke();
  g.fillStyle = NIGHT;
  const small = 3.4 * U * 1.1, big = 10.5 * U * 0.95;
  let y = (H - small * 2 - big) / 2;
  g.font = font(700, 3.4 * U);
  g.fillText(`${monthOf(show.date)} 月`, 89 * U, y + small / 2);
  y += small;
  g.font = font(900, 10.5 * U);
  g.fillText(String(dayOf(show.date)), 89 * U, y + big / 2 + 0.3 * U);
  y += big;
  g.font = font(700, 3.4 * U);
  g.fillText(String(yearOf(show.date)), 89 * U, y + small / 2);

  // 中間:演出名稱(不截斷)、場館、座位,整塊上下置中
  const left = 28.5 * U, width = 46 * U;
  const headline = ticketHeadline(show);
  const tier = headlineSize(headline);
  const details = [show.venue || show.city, show.seat].filter((v) => v !== "");
  const detailHeight = details.length * 2.7 * U * 1.45;
  let size = (tier === "normal" ? 5.2 : tier === "long" ? 3.9 : 3.1) * U;
  let lines: string[] = [];
  for (;;) {
    g.font = font(900, size);
    lines = wrap(g, headline, width);
    if (lines.length * size * 1.15 + U + detailHeight <= H - 3 * U || size < 12) break;
    size *= 0.92;
  }
  g.textAlign = "left";
  g.fillStyle = "#000";
  y = (H - (lines.length * size * 1.15 + U + detailHeight)) / 2;
  for (const line of lines) { g.fillText(line, left, y + (size * 1.15) / 2); y += size * 1.15; }
  y += U;
  g.font = font(500, 2.7 * U);
  g.globalAlpha = 0.8;
  for (const detail of details) { g.fillText(clip(g, detail, width), left, y + (2.7 * U * 1.45) / 2); y += 2.7 * U * 1.45; }
  g.globalAlpha = 1;
  g.restore();

  // 撕線上下與右側的三個缺口
  g.globalCompositeOperation = "destination-out";
  for (const [cx, cy] of [[cut, 0], [cut, H], [W, H / 2]] as const) { g.beginPath(); g.arc(cx, cy, 2.6 * U, 0, Math.PI * 2); g.fill(); }
  return canvas;
}

/** 檔名:日期加演出名稱,去掉各家系統不接受的字元 */
export function ticketFileName(show: TicketShow): string {
  const name = ticketHeadline(show).replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  return `${show.date} ${[...name].slice(0, 60).join("")}`.trim() + ".png";
}

/**
 * 畫出票根(放在深藍底上)並回傳 PNG。
 * `photoMissing`:這一場有照片但載不到,圖上沒有它 —— 呼叫端要告訴使用者,不然分享出去才發現少了照片
 */
export async function ticketPng(show: TicketShow): Promise<{ blob: Blob; photoMissing: boolean }> {
  // 網頁字型是分塊載入的:先把票面上會出現的字都載進來,canvas 才不會畫成系統字型
  const text = [ticketHeadline(show), show.venue, show.city, show.seat, initial(show.artists[0] ?? ""), "0123456789月…"].join("");
  await Promise.all([500, 700, 900].map((weight) => document.fonts.load(font(weight, 16), text))).catch(() => undefined);

  // 有照片就先載進來。照片和頁面同一個網站,畫上 canvas 之後還是可以匯出。
  // 載不到(儲存空間故障、檔案不見)就畫沒有照片的版本,和畫面上的票根一樣,不讓整張圖存不了
  let photo: HTMLImageElement | null = null;
  if (show.photo) {
    const img = new Image();
    img.src = show.photo;
    photo = await img.decode().then(() => img, () => null);
  }

  const ticket = drawTicket(show, photo);
  const out = document.createElement("canvas");
  out.width = W + MARGIN * 2;
  out.height = H + MARGIN * 2;
  const g = out.getContext("2d");
  if (!g) throw new Error("這個瀏覽器不能畫圖");
  g.fillStyle = NIGHT;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(ticket, MARGIN, MARGIN);
  const blob = await new Promise<Blob>((resolve, reject) => {
    out.toBlob((b) => (b ? resolve(b) : reject(new Error("圖片產生失敗"))), "image/png");
  });
  return { blob, photoMissing: Boolean(show.photo) && photo === null };
}
