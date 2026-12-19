// 照片三档存储：high(IndexedDB, 导出用) / mid(画布+localStorage) / thumb(库面板)
// localStorage 只放 mid 级 dataURL，超限时给出提示

const DB_NAME = "shibook";
const STORE = "photos";

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(rec) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGet(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

// ── 图片压缩 ──────────────────────────────────────────────

function compressToDataURL(file, maxEdge, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxEdge / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(im.width * scale));
      c.height = Math.max(1, Math.round(im.height * scale));
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image decode failed"));
    };
    im.src = url;
  });
}

let seq = 0;

export async function addPhotoFile(file) {
  const id = `p${Date.now()}_${seq++}`;
  const rec = {
    id,
    high: await compressToDataURL(file, 2000, 0.82),
    mid: await compressToDataURL(file, 1200, 0.72),
    thumb: await compressToDataURL(file, 240, 0.7),
  };
  await dbPut(rec);
  return { id, thumb: rec.thumb };
}

export async function getPhotoMids(ids) {
  const out = [];
  for (const id of ids) {
    const rec = await dbGet(id);
    if (rec) out.push({ id, mid: rec.mid });
  }
  return out;
}

export async function getPhotoHigh(id) {
  const rec = await dbGet(id);
  return rec?.high ?? null;
}

// 从库中删除：只删索引与 high 档，mid/thumb 留成孤儿档——页面存档里照片是 idb: 引用，
// 切页/撤销重载时 hydratePageJSON 还要按 id 回填 mid，整条删掉会让页上照片变灰点
// （「已放置的照片不受影响」承诺）。孤儿档无索引引用，库列表/自动排布都不受影响
export async function deletePhoto(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const req = store.get(id);
    req.onsuccess = () => {
      const rec = req.result;
      if (rec) {
        delete rec.high;
        store.put(rec);
      } else {
        store.delete(id);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ── 照片库（localStorage 索引） ───────────────────────────

export function loadLibrary() {
  try {
    return JSON.parse(localStorage.getItem("shibook:library") ?? "[]");
  } catch {
    return [];
  }
}

export function saveLibrary(items) {
  try {
    localStorage.setItem("shibook:library", JSON.stringify(items));
  } catch {
    // 库索引超限：仅保留最近 12 张
    try {
      localStorage.setItem("shibook:library", JSON.stringify(items.slice(-12)));
    } catch { /* ignore */ }
  }
}
