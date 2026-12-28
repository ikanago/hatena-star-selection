// ページ側から s.hatena.ne.jp を直接呼ぶと third-party cookie の制限にかかるので、
// host_permissions を持つ background から呼ぶ。
// API の使い方は本家のウィジェット (https://s.hatena.ne.jp/js/widget/star.js) に合わせている。

const STAR_ORIGIN = "https://s.hatena.ne.jp";
const MAX_QUOTE_LENGTH = 200;
const MAX_TITLE_LENGTH = 30;

function truncate(text, length, suffix = "") {
  const chars = Array.from(text);
  return chars.length > length ? chars.slice(0, length).join("") + suffix : text;
}

async function getJson(path, params) {
  const url = new URL(path, STAR_ORIGIN);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function addStar({ url, title, quote }) {
  // rks は CSRF 対策のトークン。ログインしていないと返ってこない。
  const { rks } = await getJson("/entries.json", { uri: url, no_comments: "1" });
  if (!rks) return { ok: false, reason: "login" };

  const result = await getJson("/star.add.json", {
    uri: url,
    title: truncate(title, MAX_TITLE_LENGTH, "..."),
    quote: truncate(quote, MAX_QUOTE_LENGTH),
    rks,
  });
  if (result.is_guest === 1) return { ok: false, reason: "login" };
  if (Array.isArray(result.errors)) {
    return { ok: false, reason: "error", message: String(result.errors[0]) };
  }
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "addStar") return;
  addStar(message).then(sendResponse, (error) => {
    console.error(error);
    sendResponse({ ok: false, reason: "error", message: error.message });
  });
  return true; // sendResponse を非同期で呼ぶ
});
