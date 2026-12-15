/* NavaDL content script — TikTok + Instagram
   - Nút download nổi trên video đang hover (chỉ video đó)
   - Thu thập metadata: tác giả, view, comment, ngày đăng
   - Bulk kênh TikTok (API) / Instagram (scroll grid + fetch từng bài)
*/
(() => {
  "use strict";
  const IS_TIKTOK = location.hostname.includes("tiktok.com");
  const IS_IG = location.hostname.includes("instagram.com");
  const PLATFORM = IS_TIKTOK ? "TikTok" : IS_IG ? "Instagram" : "Unknown";

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.floor(n) : 0; };
  const parseCountText = (t) => {
    if (!t) return 0;
    t = String(t).trim().replace(/,/g, "").replace(/\s/g, "");
    const m = t.match(/^([\d.]+)([KMB])?$/i);
    if (!m) { const d = t.match(/[\d.]+/); return d ? num(d[0]) : 0; }
    const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1;
    return Math.round(parseFloat(m[1]) * mult);
  };
  const fmtDate = (ts) => {
    const d = ts ? new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts) : new Date();
    if (isNaN(d)) return new Date().toISOString().slice(0, 10);
    return d.toISOString().slice(0, 10);
  };

  /* ---------- TikTok: đọc __UNIVERSAL_DATA_FOR_REHYDRATION__ ---------- */
  function tiktokRehydration() {
    try {
      const el = document.getElementById("__UNIVERSAL_DATA_FOR_REHYDRATION__");
      if (!el || !el.textContent) return null;
      return JSON.parse(el.textContent);
    } catch (e) { return null; }
  }
  function walk(obj, pred, depth) {
    if (!obj || typeof obj !== "object" || (depth || 0) > 8) return null;
    if (pred(obj)) return obj;
    for (const k of Object.keys(obj)) {
      const r = walk(obj[k], pred, (depth || 0) + 1);
      if (r) return r;
    }
    return null;
  }
  function tiktokItemFromPage() {
    const data = tiktokRehydration();
    if (!data) return null;
    const item = walk(data, (o) => o && o.id && o.video && o.author && o.stats);
    return item || null;
  }

  async function tiktokApiItemDetail(videoId) {
    try {
      const r = await fetch(
        "https://www.tiktok.com/api/item/detail/?itemId=" + encodeURIComponent(videoId),
        { credentials: "include", headers: { "Accept": "application/json" } }
      );
      if (!r.ok) return null;
      const j = await r.json();
      return j && j.itemInfo && j.itemInfo.itemStruct ? j.itemInfo.itemStruct : null;
    } catch (e) { return null; }
  }

  function tiktokVideoUrl(item) {
    if (!item || !item.video) return null;
    // downloadAddr = không watermark; playAddr = có watermark (fallback)
    return item.video.downloadAddr || item.video.playAddr || null;
  }
  function tiktokMeta(item, videoEl) {
    if (!item) {
      const v = videoEl || document.querySelector("video");
      return { platform: "TikTok", channel: currentChannelGuess(), views: 0, comments: 0, date: fmtDate(Date.now()), url: v ? v.src : null, videoId: tiktokIdFromUrl() };
    }
    return {
      platform: "TikTok",
      channel: (item.author && item.author.uniqueId) || currentChannelGuess(),
      views: num(item.stats && item.stats.playCount),
      comments: num(item.stats && item.stats.commentCount),
      date: fmtDate(item.createTime ? item.createTime * 1000 : Date.now()),
      url: tiktokVideoUrl(item),
      videoId: String(item.id || tiktokIdFromUrl() || "")
    };
  }
  function tiktokIdFromUrl() {
    const m = location.pathname.match(/\/video\/(\d+)/);
    return m ? m[1] : null;
  }
  function currentChannelGuess() {
    const m = location.pathname.match(/^\/@([A-Za-z0-9._-]+)/);
    if (m) return m[1];
    // Instagram: /tenkenh/ hoặc /tenkenh/reels/ — bỏ qua các trang hệ thống
    if (IS_IG) {
      const seg = location.pathname.split("/").filter(Boolean)[0] || "";
      if (seg && !["reel", "reels", "p", "explore", "direct", "stories", "accounts"].includes(seg)) return seg;
    }
    return "unknown";
  }

  /* ---------- Instagram ---------- */
  function igMeta(videoEl) {
    const article = videoEl ? videoEl.closest("article") : null;
    const root = article || document;
    let channel = "unknown";
    const headerLink = root.querySelector('a[href^="/"][href*="/"]');
    const authorA = (article && article.querySelector('header a[href^="/"]')) ||
      document.querySelector('article header a[href^="/"]');
    if (authorA) channel = authorA.getAttribute("href").replace(/\//g, "");
    const m = location.pathname.match(/^\/([A-Za-z0-9._-]+)\//);
    if (channel === "unknown" && m) channel = m[1];
    let date = fmtDate(Date.now());
    const timeEl = root.querySelector("time[datetime]") || document.querySelector("time[datetime]");
    if (timeEl) date = fmtDate(timeEl.getAttribute("datetime"));
    // view / comment: quét text gần bài đăng
    let views = 0, comments = 0;
    const txt = root.textContent || "";
    const vm = txt.match(/([\d,.]+[KMB]?)\s*(views|lượt xem)/i);
    if (vm) views = parseCountText(vm[1]);
    const cm = txt.match(/([\d,.]+[KMB]?)\s*(comments|bình luận)/i);
    if (cm) comments = parseCountText(cm[1]);
    // số comment đếm từ danh sách comment trong article nếu có
    if (!comments && article) {
      const c = article.querySelectorAll('ul li a[href*="#c"], ul li div');
      comments = 0; // không đoán, giữ 0 nếu không đọc được
    }
    return { platform: "Instagram", channel, views, comments, date, url: videoEl ? videoEl.src : null, videoId: "" };
  }

  /* ---------- Lấy metadata + URL video đang xem ---------- */
  async function getSingleMeta(videoEl) {
    if (IS_TIKTOK) {
      const id = tiktokIdFromUrl();
      let item = tiktokItemFromPage();
      if (!item && id) item = await tiktokApiItemDetail(id);
      const meta = tiktokMeta(item, videoEl);
      if (!meta.url && videoEl) meta.url = videoEl.src;
      return meta;
    }
    if (IS_IG) {
      const meta = igMeta(videoEl);
      if (!meta.url) {
        const og = document.querySelector('meta[property="og:video"]') ||
          document.querySelector('meta[property="og:video:secure_url"]');
        if (og) meta.url = og.getAttribute("content");
      }
      return meta;
    }
    return { platform: PLATFORM, channel: "unknown", views: 0, comments: 0, date: fmtDate(Date.now()), url: videoEl ? videoEl.src : null, videoId: "" };
  }

  /* ---------- Nút hover — 1 nút duy nhất, position:fixed, bám theo ô đang hover ----------
     Lỗi v1.0.0 (anh báo 15/12, kênh @satisfyingfinds09): nút cũ neo vào container
     của <video> — container tìm được quá to (cả trang) nên nút hiện ở góc phải
     trang, còn trang lưới kênh TikTok/IG thì không có thẻ <video> nào nên không
     có nút nào cả. Cách sửa: không neo vào container nữa; dùng 1 nút fixed duy
     nhất, di chuột tới đâu thì nút nhảy tới góc phải trên của đúng ô/video đó. */
  const hoverBtn = document.createElement("button");
  hoverBtn.className = "navadl-hover-btn navadl-fixed-btn";
  hoverBtn.type = "button";
  hoverBtn.title = "Tải video này (NavaDL — không logo, chất lượng cao nhất)";
  hoverBtn.textContent = "⬇";
  document.documentElement.appendChild(hoverBtn);
  let hoverTarget = null; // {kind:'video', video} | {kind:'tile', videoId, channel, href}

  function tileFromEventTarget(t) {
    if (!t || !t.closest) return null;
    // TikTok lưới kênh / tìm kiếm: <a href="/@user/video/123">
    const a = t.closest('a[href*="/video/"], a[href*="/reel/"], a[href*="/p/"]');
    if (!a) return null;
    const href = a.getAttribute("href") || "";
    let m = href.match(/\/video\/(\d+)/);
    if (m) return { kind: "tile", videoId: m[1], channel: currentChannelGuess(), href, el: a };
    m = href.match(/\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
    if (m) return { kind: "tile", videoId: m[1], channel: currentChannelGuess(), href, el: a };
    return null;
  }
  function targetFromEventTarget(t) {
    if (!t || !t.closest) return null;
    const v = t.closest ? t.closest("video") : null;
    // Ưu tiên video đang phát (trang xem video / feed), nếu không có thì ô lưới
    if (v && (v.src || v.currentSrc)) return { kind: "video", video: v, el: v };
    // Nếu chuột đang trên 1 thẻ video nhưng chưa có src thì vẫn tính là video
    if (v) return { kind: "video", video: v, el: v };
    return tileFromEventTarget(t);
  }
  function positionBtnFor(target) {
    const el = target.el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r || r.width < 40 || r.height < 40) return;
    hoverBtn.style.left = Math.max(4, r.right - 54) + "px";
    hoverBtn.style.top = Math.max(4, r.top + 10) + "px";
    hoverBtn.style.right = "auto";
  }
  function showHoverBtn(target) {
    hoverTarget = target;
    positionBtnFor(target);
    hoverBtn.classList.add("navadl-show");
  }
  function hideHoverBtn() { hoverTarget = null; hoverBtn.classList.remove("navadl-show"); }

  document.addEventListener("mouseover", (e) => {
    if (e.target === hoverBtn) return;
    const target = targetFromEventTarget(e.target);
    if (target) showHoverBtn(target);
    else if (!hoverBtn.contains(e.target)) hideHoverBtn();
  }, true);
  document.addEventListener("mouseout", (e) => {
    // Chỉ ẩn khi chuột rời hẳn khỏi ô/video và không đi sang nút
    if (e.relatedTarget === hoverBtn || hoverBtn.contains(e.relatedTarget)) return;
    const target = e.relatedTarget ? targetFromEventTarget(e.relatedTarget) : null;
    if (!target) hideHoverBtn();
  }, true);
  // Cuộn trang thì nút phải bám theo ô (hoặc ẩn đi nếu ô đã cuộn khỏi màn hình)
  document.addEventListener("scroll", () => {
    if (!hoverTarget) return;
    const r = hoverTarget.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) hideHoverBtn();
    else positionBtnFor(hoverTarget);
  }, true);

  async function getMetaForTile(tile) {
    if (IS_TIKTOK) {
      const item = await tiktokApiItemDetail(tile.videoId);
      if (item) return tiktokMeta(item, null);
      return { platform: "TikTok", channel: tile.channel || currentChannelGuess(), views: 0, comments: 0, date: fmtDate(Date.now()), url: null, videoId: tile.videoId };
    }
    // Instagram: fetch trang bài để lấy og:video + số liệu
    try {
      const r = await fetch("https://www.instagram.com" + tile.href.split("?")[0], { credentials: "include" });
      if (r.ok) {
        const html = await r.text();
        const vm = html.match(/"video_url":"(https:[^"]+)"/) || html.match(/<meta property="og:video" content="([^"]+)"/);
        const tm = html.match(/"taken_at_timestamp":(\d+)/);
        const cm = html.match(/"edge_media_to_comment":\{"count":(\d+)/);
        const vw = html.match(/"video_view_count":(\d+)/);
        return { platform: "Instagram", channel: tile.channel || currentChannelGuess(), views: num(vw && vw[1]), comments: num(cm && cm[1]), date: fmtDate(tm ? tm[1] * 1000 : Date.now()), url: vm ? vm[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/") : null, videoId: tile.videoId };
      }
    } catch (e) {}
    return { platform: "Instagram", channel: tile.channel || currentChannelGuess(), views: 0, comments: 0, date: fmtDate(Date.now()), url: null, videoId: tile.videoId };
  }

  hoverBtn.addEventListener("click", async (e) => {
    e.stopPropagation(); e.preventDefault();
    if (!hoverTarget || hoverBtn.classList.contains("navadl-busy")) return;
    const target = hoverTarget;
    hoverBtn.classList.add("navadl-busy");
    hoverBtn.textContent = "…";
    try {
      const meta = target.kind === "video" ? await getSingleMeta(target.video) : await getMetaForTile(target);
      if (!meta.url) { alert("NavaDL: không lấy được link video này (TikTok/IG có thể đã đổi cách nhúng video). Thử mở hẳn video đó ra rồi bấm nút lại."); return; }
      const res = await chrome.runtime.sendMessage({ type: "NAVADL_DOWNLOAD_SINGLE", meta });
      if (res && res.ok === false) alert("NavaDL: " + (res.error || "không tải được video này."));
      else if (res && res.warnFolder) alert("NavaDL: Chrome đã thu hồi quyền ghi vào thư mục anh chọn, nên file này tải về bằng cách thường (có thể hiện hộp Save As). Bấm icon NavaDL → 'Cho phép lại thư mục đã chọn' rồi tải lại là hết.");
    } catch (err) {
      alert("NavaDL: " + (err && err.message ? err.message : err));
    } finally {
      hoverBtn.classList.remove("navadl-busy");
      hoverBtn.textContent = "⬇";
    }
  });
  // Giữ nút hiện khi chuột đi từ ô sang nút
  hoverBtn.addEventListener("mouseenter", () => { if (hoverTarget) hoverBtn.classList.add("navadl-show"); });
  hoverBtn.addEventListener("mouseleave", hideHoverBtn);

  /* ---------- Bulk kênh ---------- */
  let channelRunning = false;

  async function tiktokChannelList(username, want) {
    const out = [];
    let secUid = null;
    const data = tiktokRehydration();
    if (data) {
      const u = walk(data, (o) => o && o.user && o.user.secUid);
      if (u) secUid = u.user.secUid;
    }
    if (!secUid) {
      try {
        const r = await fetch("https://www.tiktok.com/api/user/detail/?uniqueId=" + encodeURIComponent(username), { credentials: "include" });
        if (r.ok) { const j = await r.json(); secUid = j && j.userInfo && j.userInfo.user && j.userInfo.user.secUid; }
      } catch (e) {}
    }
    if (!secUid) return { ok: false, error: "Không lấy được secUid của kênh @" + username + " (TikTok có thể đã đổi API hoặc cần đăng nhập)." };
    let cursor = "0";
    while (out.length < want) {
      const url = "https://www.tiktok.com/api/post/item_list/?secUid=" + encodeURIComponent(secUid) +
        "&count=30&cursor=" + encodeURIComponent(cursor) + "&sourceType=8";
      const r = await fetch(url, { credentials: "include", headers: { "Accept": "application/json" } });
      if (!r.ok) return { ok: false, error: "TikTok API trả lỗi HTTP " + r.status + " — thử lại sau hoặc đăng nhập TikTok." };
      const j = await r.json();
      const items = (j && j.itemList) || [];
      if (!items.length) break;
      for (const it of items) {
        out.push(tiktokMeta(it, null));
        if (out.length >= want) break;
      }
      if (!j.hasMore) break;
      cursor = String(j.cursor || "0");
      await sleep(800);
    }
    return { ok: true, items: out.slice(0, want) };
  }

  async function igChannelList(username, want) {
    // Bước 1: thử web_profile_info API (hoạt động với một số tài khoản)
    try {
      const r = await fetch("https://i.instagram.com/api/v1/users/web_profile_info/?username=" + encodeURIComponent(username),
        { credentials: "include", headers: { "X-IG-App-ID": "936619743392459" } });
      if (r.ok) {
        const j = await r.json();
        const edges = (((j || {}).data || {}).user || {}).edge_owner_to_timeline_media || {};
        const nodes = (edges.edges || []).map((e) => e.node).filter(Boolean);
        if (nodes.length) {
          const items = nodes.slice(0, want).map((n) => ({
            platform: "Instagram", channel: username,
            views: num(n.video_view_count) || 0,
            comments: num(n.edge_media_to_comment && n.edge_media_to_comment.count),
            date: fmtDate(n.taken_at_timestamp ? n.taken_at_timestamp * 1000 : Date.now()),
            url: n.video_url || null, videoId: n.shortcode || "",
            _shortcode: n.shortcode, _isVideo: !!n.is_video
          }));
          return { ok: true, items };
        }
      }
    } catch (e) {}
    // Bước 2: fallback — scroll grid, thu link /reel/ và /p/, rồi fetch từng bài
    const links = [];
    const seen = new Set();
    let noNew = 0;
    while (links.length < want && noNew < 8) {
      document.querySelectorAll('a[href^="/reel/"], a[href^="/p/"]').forEach((a) => {
        const href = a.getAttribute("href").split("?")[0];
        if (!seen.has(href)) { seen.add(href); links.push(href); }
      });
      const before = links.length;
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(1500);
      if (links.length === before) noNew++; else noNew = 0;
    }
    const items = [];
    for (const href of links.slice(0, want)) {
      if (!channelRunning) break;
      try {
        const r = await fetch("https://www.instagram.com" + href, { credentials: "include" });
        if (!r.ok) continue;
        const html = await r.text();
        const vm = html.match(/"video_url":"(https:[^"]+)"/) || html.match(/<meta property="og:video" content="([^"]+)"/);
        const url = vm ? vm[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/") : null;
        const sc = href.split("/")[2] || "";
        const tm = html.match(/"taken_at_timestamp":(\d+)/);
        const cm = html.match(/"edge_media_to_comment":\{"count":(\d+)/);
        const vw = html.match(/"video_view_count":(\d+)/);
        items.push({ platform: "Instagram", channel: username, views: num(vw && vw[1]), comments: num(cm && cm[1]), date: fmtDate(tm ? tm[1] * 1000 : Date.now()), url, videoId: sc, _shortcode: sc, _isVideo: true });
      } catch (e) {}
      await sleep(1200);
    }
    if (!items.length) return { ok: false, error: "Không thu thập được video nào từ kênh @" + username + " (IG cần đăng nhập / giới hạn)." };
    return { ok: true, items };
  }

  async function startChannel(count) {
    if (channelRunning) return;
    channelRunning = true;
    const username = currentChannelGuess();
    const send = (m) => chrome.runtime.sendMessage(m).catch(() => {});
    send({ type: "NAVADL_CHANNEL_PROGRESS", stage: "collecting", text: "Đang thu thập danh sách video của @" + username + "…" });
    let res;
    if (IS_TIKTOK) res = await tiktokChannelList(username, count);
    else if (IS_IG) res = await igChannelList(username, count);
    else res = { ok: false, error: "Trang hiện tại không phải TikTok/Instagram." };
    if (!res.ok) {
      send({ type: "NAVADL_CHANNEL_PROGRESS", stage: "error", text: res.error });
      channelRunning = false;
      return;
    }
    const items = res.items.filter((it) => it.url);
    const missing = res.items.length - items.length;
    send({ type: "NAVADL_CHANNEL_PROGRESS", stage: "collected", total: items.length,
      text: "Thu được " + items.length + " video" + (missing ? " (" + missing + " video không lấy được link, bỏ qua)" : "") + ". Bắt đầu tải…" });
    for (let i = 0; i < items.length; i++) {
      if (!channelRunning) { send({ type: "NAVADL_CHANNEL_PROGRESS", stage: "stopped", text: "Đã dừng ở video " + i + "/" + items.length }); break; }
      send({ type: "NAVADL_CHANNEL_PROGRESS", stage: "downloading", index: i + 1, total: items.length, text: "Đang tải " + (i + 1) + "/" + items.length });
      await chrome.runtime.sendMessage({ type: "NAVADL_DOWNLOAD_SINGLE", meta: items[i], batchIndex: i + 1, batchTotal: items.length }).catch(() => {});
      await sleep(1500);
    }
    if (channelRunning) send({ type: "NAVADL_CHANNEL_PROGRESS", stage: "done", text: "Xong: đã gửi tải " + items.length + " video." });
    channelRunning = false;
  }

  /* ---------- Lắng nghe từ popup/background ---------- */
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "NAVADL_GET_PAGE_INFO") {
      const video = document.querySelector("video");
      sendResponse({ platform: PLATFORM, channel: currentChannelGuess(), url: location.href, hasVideo: !!video });
      return true;
    }
    if (msg.type === "NAVADL_DOWNLOAD_CURRENT") {
      getSingleMeta(document.querySelector("video")).then((meta) => {
        chrome.runtime.sendMessage({ type: "NAVADL_DOWNLOAD_SINGLE", meta }).then((r) => sendResponse(r)).catch((e) => sendResponse({ ok: false, error: String(e) }));
      });
      return true;
    }
    if (msg.type === "NAVADL_START_CHANNEL") {
      startChannel(num(msg.count) || 10);
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === "NAVADL_STOP_CHANNEL") {
      channelRunning = false;
      sendResponse({ ok: true });
      return true;
    }
  });

  // Nút hover v1.0.1 dùng event delegation (mouseover toàn trang) nên không cần
  // quét <video> nữa — lưới kênh không có thẻ <video> vẫn hiện nút bình thường.
})();
