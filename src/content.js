(() => {
  const MAX_QUOTE_LENGTH = 200;
  const LOGIN_URL = "https://www.hatena.ne.jp/login";
  const GAP = 8;

  const STYLE = `
    :host { all: initial; position: fixed; z-index: 2147483647; }
    :host([hidden]) { display: none; }
    button, a {
      display: block; box-sizing: border-box; margin: 0; padding: 6px 12px;
      border: 1px solid #0002; border-radius: 999px;
      background: #fff; color: #333; box-shadow: 0 2px 8px #0003;
      font: 13px/1.4 system-ui, sans-serif; text-decoration: none;
      white-space: nowrap; cursor: pointer;
    }
    button:hover, a:hover { background: #fff8e1; }
    button:focus-visible, a:focus-visible { outline: 2px solid #ffb400; }
    button:disabled { cursor: default; }
    .star { color: #ffb400; margin-right: 4px; }
    [hidden] { display: none; }
  `;

  const host = document.createElement("div");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const button = document.createElement("button");
  button.type = "button";
  const star = document.createElement("span");
  star.className = "star";
  star.textContent = "★";
  const label = document.createElement("span");
  label.setAttribute("role", "status");
  button.append(star, label);
  const login = document.createElement("a");
  login.target = "_blank";
  login.rel = "noopener";
  login.textContent = "はてなにログインする";
  root.append(style, button, login);

  let target = null; // { range, url, title, quote }
  let pointerDown = false;
  let timer;

  // 選択範囲が 1 つの記事に収まっているときだけ、その記事のスター情報を返す。
  // ブログのトップページのように記事が並ぶページがあるので、記事ごとに探す。
  function findTarget() {
    const selection = document.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
    const quote = selection.toString().trim();
    if (!quote) return null;

    const range = selection.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const container = element
      ?.closest("article")
      ?.querySelector("[data-hatena-star-container][data-hatena-star-url]");
    if (!container) return null;

    return {
      range: range.cloneRange(),
      quote,
      url: container.dataset.hatenaStarUrl,
      title: container.dataset.hatenaStarTitle ?? "",
    };
  }

  function place() {
    if (!target || host.hidden) return;
    const rects = target.range.getClientRects();
    const rect = rects[rects.length - 1];
    if (!rect) return hide();
    const { offsetWidth: width, offsetHeight: height } = host;
    const viewportWidth = document.documentElement.clientWidth;
    const below = rect.bottom + GAP;
    let top = below + height > window.innerHeight ? rect.top - GAP - height : below;
    // 長い選択の終わりが画面の外にあっても、選択範囲が見えている間は画面内に出す
    const bounds = target.range.getBoundingClientRect();
    if (bounds.bottom > 0 && bounds.top < window.innerHeight) {
      top = Math.min(Math.max(top, GAP), window.innerHeight - height - GAP);
    }
    const left = Math.min(Math.max(rect.right - width / 2, GAP), viewportWidth - width - GAP);
    host.style.top = `${top}px`;
    host.style.left = `${left}px`;
  }

  function hide() {
    clearTimeout(timer);
    target = null;
    host.hidden = true;
  }

  function show(text, { disabled = false, needsLogin = false } = {}) {
    label.textContent = text;
    button.disabled = disabled;
    button.hidden = needsLogin;
    login.hidden = !needsLogin;
    if (!host.isConnected) document.documentElement.append(host);
    host.hidden = false;
    place();
  }

  function update() {
    const next = findTarget();
    if (!next) return hide();
    target = next;
    const tooLong = Array.from(next.quote).length > MAX_QUOTE_LENGTH;
    show(tooLong ? `スターをつける（引用は先頭${MAX_QUOTE_LENGTH}字）` : "スターをつける");
  }

  function scheduleUpdate(delay) {
    clearTimeout(timer);
    timer = setTimeout(update, delay);
  }

  async function addStar() {
    const current = target;
    if (!current) return;
    show("つけてる…", { disabled: true });
    let result;
    try {
      const { url, title, quote } = current;
      result = await chrome.runtime.sendMessage({ type: "addStar", url, title, quote });
    } catch (error) {
      // 拡張を更新したあと、開いたままのページから呼ぶとここに来る
      console.error("[hatena-star-selection]", error);
      result = { ok: false };
    }

    if (result?.ok) {
      // 本家のウィジェットにスターを読み直させる
      document.dispatchEvent(new Event("hatena:star:requestreload"));
    }
    if (target !== current) return; // 待っている間に別の場所が選ばれた

    if (result?.ok) {
      show("つけた！", { disabled: true });
      timer = setTimeout(hide, 1200);
    } else if (result?.reason === "login") {
      login.href = `${LOGIN_URL}?location=${encodeURIComponent(location.href)}`;
      show("", { needsLogin: true });
    } else {
      show("つけられなかった。もう一度？");
    }
  }

  const isOwnEvent = (event) => event.composedPath().includes(host);

  // ボタンを押しても選択が外れないようにする
  host.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", (event) => {
    if (event.isTrusted) addStar(); // ページのスクリプトに勝手に押させない
  });

  document.addEventListener("pointerdown", (event) => {
    if (!isOwnEvent(event)) pointerDown = true;
  }, true);
  for (const type of ["pointerup", "pointercancel"]) {
    document.addEventListener(type, (event) => {
      pointerDown = false;
      if (!isOwnEvent(event)) scheduleUpdate(0);
    }, true);
  }
  // キーボードやタッチのハンドルで選択を変えたとき
  document.addEventListener("selectionchange", () => {
    if (document.getSelection()?.isCollapsed ?? true) hide();
    else if (!pointerDown) scheduleUpdate(200);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hide();
  });
  window.addEventListener("scroll", place, { passive: true, capture: true });
  window.addEventListener("resize", place);

  // 読み込まれる前に選択されていた場合
  scheduleUpdate(0);
})();
