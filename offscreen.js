/* NavaDL offscreen document — ghi file vào thư mục đã chọn.
   Popup lưu directory handle vào IndexedDB (cùng origin extension);
   offscreen doc đọc lại handle, fetch video blob, ghi bằng FileSystemWritableFileStream.
   File System Access API không chạy được trong service worker nên cần offscreen doc.
*/
"use strict";

const DB_NAME = "navadl";
const STORE = "handles";
const KEY = "saveDir";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function getHandle() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "NAVADL_OFFSCREEN_WRITE") return false;
  (async () => {
    try {
      const dir = await getHandle();
      if (!dir) return { ok: false, error: "no-folder" };
      // Xin lại quyền ghi nếu Chrome đã thu hồi (cần gesture — nếu không được thì fallback)
      // Chỉ kiểm tra, KHÔNG gọi requestPermission ở đây: offscreen không có
      // user gesture nên Chrome sẽ từ chối ngay. Quyền phải được cấp lại trong
      // popup (nút "Cho phép lại thư mục đã chọn") — chỗ đó có cú bấm của anh.
      const perm = await dir.queryPermission({ mode: "readwrite" });
      if (perm !== "granted") return { ok: false, error: "need-grant" };
      const resp = await fetch(msg.url, { credentials: "include" });
      if (!resp.ok) return { ok: false, error: "fetch HTTP " + resp.status };
      const blob = await resp.blob();
      const fileHandle = await dir.getFileHandle(msg.filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  })().then((r) => sendResponse(r));
  return true;
});
