/**
 * 還沒存的批次清單,暫存在這台裝置的瀏覽器裡(IndexedDB)。
 *
 * 為什麼要有:清單原本只活在那一頁的 state 裡,重新整理、誤關、連線出錯後離開就沒了,
 * 而辨識用掉的每月次數拿不回來(ADR-0010)。
 *
 * 只存「這一列是什麼」(照片、欄位內容、送出去了沒),不存畫面上的說明文字:
 * 說明只在當下成立(哪一欄沒過、連線怎麼了),留到下次打開會和實際狀況對不上。
 *
 * 這裡的資料不進伺服器,也不是權限邊界:它只是使用者自己還沒送出的草稿,
 * 用 `owner`(登入者的 id)分開,同一個瀏覽器換人登入不會看到別人的清單。
 * 瀏覽器不給用(無痕模式、空間滿了)時每個函式都安靜地回報失敗,畫面照常能用,只是不暫存。
 */

const NAME = "live-memoir-batch";
const ROWS = "rows";
const PHOTOS = "photos";
/** 放超過這麼久的草稿在下次打開時清掉:票券照片不該無限期留在裝置上 */
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export type Draft = {
  key: number;
  preview: string;
  photo: Blob;
  values: Record<string, string>;
  /** 送去辨識之後還沒有結果:重新打開時代表上次沒讀完 */
  reading: boolean;
  /** 已經送去儲存、還不知道結果(也用來擋另一個分頁重複送同一場) */
  unsure: boolean;
};

type RowRecord = { owner: string; key: number; at: number; values: Record<string, string>; reading: boolean; unsure: boolean };
type PhotoRecord = { owner: string; key: number; preview: string; photo: Blob };

/** 開過一次失敗就不再試:不然每個操作都要等到逾時 */
let off = false;

function open(): Promise<IDBDatabase | null> {
  if (off || typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (db: IDBDatabase | null) => {
      if (done) {
        db?.close();
        return;
      }
      done = true;
      if (!db) off = true;
      resolve(db);
    };
    try {
      const request = indexedDB.open(NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(ROWS, { keyPath: ["owner", "key"] });
        request.result.createObjectStore(PHOTOS, { keyPath: ["owner", "key"] });
      };
      request.onsuccess = () => finish(request.result);
      request.onerror = () => finish(null);
      request.onblocked = () => finish(null);
      setTimeout(() => finish(null), 3000);
    } catch {
      finish(null);
    }
  });
}

/** 跑一個交易;`null` 是沒做成(瀏覽器不給用或交易失敗),做成了回 `[結果]` */
async function run<T>(mode: IDBTransactionMode, work: (rows: IDBObjectStore, photos: IDBObjectStore, set: (value: T) => void) => void): Promise<[T | undefined] | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    let out: T | undefined;
    let tx: IDBTransaction | undefined;
    try {
      tx = db.transaction([ROWS, PHOTOS], mode);
      tx.oncomplete = () => { db.close(); resolve([out]); };
      const fail = () => { db.close(); resolve(null); };
      tx.onerror = fail;
      tx.onabort = fail;
      work(tx.objectStore(ROWS), tx.objectStore(PHOTOS), (value) => { out = value; });
    } catch {
      // 做到一半丟例外:前面已經排進去的寫入不要提交(不然會留下沒有照片的列)
      try { tx?.abort(); } catch { /* 交易已經結束 */ }
      db.close();
      resolve(null);
    }
  });
}

const mine = (owner: string) => IDBKeyRange.bound([owner, 0], [owner, Number.MAX_SAFE_INTEGER]);

/** 這個人上次沒存完的清單,照加入的順序;`null` 是這個瀏覽器沒辦法暫存 */
export async function loadDraft(owner: string): Promise<Draft[] | null> {
  const got = await run<{ rows: RowRecord[]; photos: PhotoRecord[]; all: RowRecord[] }>("readonly", (rows, photos, set) => {
    const found: { rows: RowRecord[]; photos: PhotoRecord[]; all: RowRecord[] } = { rows: [], photos: [], all: [] };
    set(found);
    rows.getAll(mine(owner)).onsuccess = (e) => { found.rows = (e.target as IDBRequest<RowRecord[]>).result; };
    rows.getAll().onsuccess = (e) => { found.all = (e.target as IDBRequest<RowRecord[]>).result; };
    photos.getAll(mine(owner)).onsuccess = (e) => { found.photos = (e.target as IDBRequest<PhotoRecord[]>).result; };
  });
  if (!got || !got[0]) return null;
  const photoOf = new Map(got[0].photos.map((p) => [p.key, p]));
  const fresh = Date.now() - KEEP_MS;
  const drafts: Draft[] = [];
  const stale = new Set<number>(got[0].photos.map((p) => p.key));
  for (const row of got[0].rows) {
    const photo = photoOf.get(row.key);
    if (!photo || row.at < fresh) {
      stale.add(row.key);
      continue;
    }
    stale.delete(row.key);
    drafts.push({ key: row.key, preview: photo.preview, photo: photo.photo, values: row.values, reading: row.reading, unsure: row.unsure });
  }
  for (const key of stale) await dropDraft(owner, key);
  // 別人放過期的也順手清掉:共用的電腦上,不再回來的人的票券照片不該一直留著
  for (const row of got[0].all) if (row.owner !== owner && row.at < fresh) await dropDraft(row.owner, row.key);
  return drafts.sort((a, b) => a.key - b.key);
}

/** 新的一列(連照片)。回 `false` 是沒存成 */
export async function addDraft(owner: string, draft: Draft): Promise<boolean> {
  const { key, preview, photo, values, reading, unsure } = draft;
  const done = await run<true>("readwrite", (rows, photos) => {
    rows.put({ owner, key, at: Date.now(), values, reading, unsure } satisfies RowRecord);
    photos.put({ owner, key, preview, photo } satisfies PhotoRecord);
  });
  return done !== null;
}

/**
 * 改一列的內容。那一列已經不在(別的分頁存掉或移除了、瀏覽器清掉了)就不動,不會把它寫回來,回 `gone`;
 * 寫不進去回 `fail`。`ifReading`:只有那一列還在等辨識結果時才改 ——
 * 使用者已經動手填過的列,晚到的辨識結果不要蓋掉它。
 */
export async function editDraft(owner: string, key: number, change: Partial<Pick<Draft, "values" | "reading" | "unsure">>, ifReading = false): Promise<"ok" | "gone" | "fail"> {
  const done = await run<"ok" | "gone">("readwrite", (rows, _photos, set) => {
    const read = rows.get([owner, key]);
    read.onsuccess = () => {
      const now = read.result as RowRecord | undefined;
      if (!now) {
        set("gone");
        return;
      }
      set("ok");
      if (!ifReading || now.reading) rows.put({ ...now, ...change } satisfies RowRecord);
    };
  });
  return done?.[0] ?? "fail";
}

/**
 * 要送去儲存之前先佔住這一列。同一個交易裡檢查又標記,兩個分頁不會同時佔到:
 * `gone` 是別的分頁已經存掉或移除了;`busy` 是已經送出過、還不知道結果;`off` 是沒辦法暫存(照常送)。
 */
export async function claimDraft(owner: string, key: number): Promise<"ok" | "gone" | "busy" | "off"> {
  const done = await run<"ok" | "gone" | "busy">("readwrite", (rows, _photos, set) => {
    const read = rows.get([owner, key]);
    read.onsuccess = () => {
      const now = read.result as RowRecord | undefined;
      if (!now) set("gone");
      else if (now.unsure) set("busy");
      else {
        rows.put({ ...now, unsure: true } satisfies RowRecord);
        set("ok");
      }
    };
  });
  return done?.[0] ?? "off";
}

export async function dropDraft(owner: string, key: number): Promise<boolean> {
  const done = await run<true>("readwrite", (rows, photos) => {
    rows.delete([owner, key]);
    photos.delete([owner, key]);
  });
  return done !== null;
}
