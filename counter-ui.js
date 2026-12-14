// カウンターボタン・列数・文字サイズ・長押し編集。
// ===================================
// カウント値の文字サイズ
// ===================================

const COUNT_FONT_SIZE_KEY = "countFontSize";
const ALLOWED_FONT_SIZES = [8, 20, 32, 44, 56];
function readCountFontSize() {
  const value = Number(machineStorage.getItem(COUNT_FONT_SIZE_KEY));
  // 旧スライダーの保存値は、最も近い選択肢へ移行する。
  return machineStorage.getItem(COUNT_FONT_SIZE_KEY) === null ? 32 :
    ALLOWED_FONT_SIZES.reduce((nearest, size) =>
      Math.abs(size - value) < Math.abs(nearest - value) ? size : nearest, 32);
}
let countFontSize = readCountFontSize();
function updateFontSizeSelection() {
  numberFontSizePreview.style.fontSize = `${countFontSize}px`;
  fontSizeButtons.forEach(button => {
    const active = Number(button.dataset.fontSize) === countFontSize;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}
fontSizeButtons.forEach(button => button.addEventListener("click", function() {
  countFontSize = Number(button.dataset.fontSize);
  machineStorage.setItem(COUNT_FONT_SIZE_KEY, String(countFontSize));
  updateFontSizeSelection();
  renderCounters();
}));
updateFontSizeSelection();

// ===================================
// カウンターの横並び数（縦1～4列／横1～6列）
// ===================================

const LEGACY_COLUMN_STORAGE_KEY = "counterColumns";
const PORTRAIT_COLUMN_STORAGE_KEY = "counterColumnsPortrait";
const LANDSCAPE_COLUMN_STORAGE_KEY = "counterColumnsLandscape";
const DEFAULT_COLUMNS = 1;

// 以前の共通設定を引き継ぐ。縦表示は最大4列へ収め、横表示は最大6列を維持する。
function readColumns(key, maximum) {
  const saved = machineStorage.getItem(key) ?? machineStorage.getItem(LEGACY_COLUMN_STORAGE_KEY);
  const value = Number(saved);
  return saved !== null && Number.isInteger(value) && value >= 1
    ? Math.min(value, maximum)
    : DEFAULT_COLUMNS;
}

let portraitColumnCount = readColumns(PORTRAIT_COLUMN_STORAGE_KEY, 4);
let landscapeColumnCount = readColumns(LANDSCAPE_COLUMN_STORAGE_KEY, 6);

function getActiveColumnCount() {
  if (isKabaneriMachine()) return 3;
  return document.documentElement.classList.contains("landscape-mode")
    ? landscapeColumnCount : portraitColumnCount;
}

// 表示中の向きだけの列数を適用し、入力欄はそれぞれ独立して表示する。
function applyColumnCount() {
  const count = getActiveColumnCount();
  counterList.dataset.columns = String(count);
  commonCounterList.dataset.columns = String(count);
  portraitColumnSelect.value = String(portraitColumnCount);
  landscapeColumnSelect.value = String(landscapeColumnCount);
  // 開いている小役選択欄も表示方向に合わせる（計算式の内容は変更しない）。
  document.querySelectorAll(".probability-counter-grid").forEach(grid => {
    grid.dataset.columns = String(count);
  });
  // カウンターDOMは維持したまま、列数変更後の幅に合わせて数字のみ調整する。
  requestAnimationFrame(resizeCounterNumbers);
}

portraitColumnSelect.addEventListener("change", function() {
  const count = Number(portraitColumnSelect.value);
  if (!Number.isInteger(count) || count < 1 || count > 4) return;
  portraitColumnCount = count;
  machineStorage.setItem(PORTRAIT_COLUMN_STORAGE_KEY, String(count));
  applyColumnCount();
});

landscapeColumnSelect.addEventListener("change", function() {
  const count = Number(landscapeColumnSelect.value);
  if (!Number.isInteger(count) || count < 1 || count > 6) return;
  landscapeColumnCount = count;
  machineStorage.setItem(LANDSCAPE_COLUMN_STORAGE_KEY, String(count));
  applyColumnCount();
});

applyColumnCount();


// ===================================
// カウントボタンの形（四角・丸）
// ===================================

const SHAPE_STORAGE_KEY = "counterShape";

function applyCounterShape(shape) {
  const selectedShape = shape === "circle" ? "circle" : "square";
  counterList.dataset.shape = selectedShape;
  commonCounterList.dataset.shape = selectedShape;

  shapeButtons.forEach(button => {
    const selected = button.dataset.counterShape === selectedShape;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

shapeButtons.forEach(button => {
  button.addEventListener("click", function() {
    const shape = button.dataset.counterShape;
    applyCounterShape(shape);
    machineStorage.setItem(SHAPE_STORAGE_KEY, shape);
  });
});

applyCounterShape(machineStorage.getItem(SHAPE_STORAGE_KEY));


// ===================================
// 文字色の自動調整
// ===================================

function getTextColors(color) {
  const hex = color.replace("#", "");

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  const brightness =
    (r * 299 + g * 587 + b * 114) / 1000;

  if (brightness > 155) {
    return {
      main: "#202B3D",
      sub: "#52647F"
    };
  }

  return {
    main: "#FFFFFF",
    sub: "#B9C7DC"
  };
}


// ===================================
// カウンター画面：加算・減算の切り替え
// ===================================

// 再起動時は安全のため加算モードから開始する。
decrementSwitch.checked = false;

decrementSwitch.addEventListener("change", function() {
  renderCounters();
});


// ===================================
// メイン画面
// ===================================

const LONG_PRESS_MS = 550;
const LONG_PRESS_MOVE_LIMIT = 12;

// カウンターの表示更新をDOM作成から分離する。
// 既存ボタンを維持することで、連続タップ時のフォーカスや長押し状態を壊さない。
function updateCounterNumber(counterData, button, titleText) {
  const number = button.parentElement?.querySelector(":scope > .number");
  if (!number) return;
  number.textContent = counterData.count;
  // 4列時と同じボタン幅を基準にし、列数に関係なく選択中の文字サイズを維持する。
  const width = button.getBoundingClientRect().width || 150;
  const digits = String(counterData.count).length;
  const safeSize = Math.max(8, Math.floor((width - 12) / Math.max(digits * 0.62, 1)));
  const displaySize = appContent.classList.contains("compact-view")
    ? Math.max(12, Math.round(countFontSize * 0.55)) : countFontSize;
  number.style.fontSize = `${Math.min(displaySize, safeSize)}px`;
  const operation = decrementSwitch.checked ? "減算" : "加算";
  button.setAttribute("aria-label",
    `${isKabaneriMachine() ? kabaneriCounterLabel(counterData) : titleText}、${counterData.count}回。タップで${operation}、長押しで数値編集`);
}

// 数字の描画位置を基準に、枠の上余白と行間を揃える。
const counterSpacingContext = document.createElement("canvas").getContext("2d");
function counterTextInk(element, text) {
  const style = getComputedStyle(element);
  const size = parseFloat(style.fontSize);
  const line = parseFloat(style.lineHeight) || size * 1.2;
  const ctx = counterSpacingContext;
  if (!ctx) return { topFromBottom: line * 0.85, bottomGap: line * 0.15 };
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const m = ctx.measureText(text);
  const ascent = m.fontBoundingBoxAscent ?? size * 0.8;
  const descent = m.fontBoundingBoxDescent ?? size * 0.2;
  const baseline = (line - ascent - descent) / 2 + ascent;
  return {
    topFromBottom: line - baseline + (m.actualBoundingBoxAscent ?? size * 0.7),
    bottomGap: line - baseline - (m.actualBoundingBoxDescent ?? 0),
    inkDescent: m.actualBoundingBoxDescent ?? 0
  };
}

// 日本語などの代替フォントでも、小役名の実際の最終行ベースラインを取得する。
function counterLabelBottomGap(label) {
  const ink = counterTextInk(label, label.textContent);
  const marker = document.createElement("span");
  marker.style.cssText = "display:inline-block;width:0;height:0;padding:0;border:0;vertical-align:baseline";
  marker.setAttribute("aria-hidden", "true");
  // 小役名を基準に測り、行の移動によるoffsetTopの丸め誤差を避ける。
  const previousPosition = label.style.position;
  label.style.position = "relative";
  label.appendChild(marker);
  const gap = marker.offsetParent === label
    ? label.clientHeight - marker.offsetTop - (ink.inkDescent ?? 0)
    : ink.bottomGap;
  marker.remove();
  label.style.position = previousPosition;
  return gap;
}

function balanceCounterSpacing(list) {
  if (!list.getClientRects().length) return;
  const items = Array.from(list.children).filter(item => item.classList.contains("counter-item"));
  if (!items.length) return;
  // 実際に折り返された行を取得する。端数行・横表示にも対応する。
  const rows = [];
  for (const item of items) {
    const y = item.offsetTop;
    const previous = rows[rows.length - 1];
    if (previous && previous.y === y) previous.items.push(item);
    else rows.push({ y, items: [item] });
  }
  const rowBottomGaps = rows.map(row => {
    const labels = row.items.map(item => item.querySelector(".title"));
    const tallestLabel = Math.max(...labels.map(label => label.offsetHeight));
    return Math.min(...labels.filter(label => label.offsetHeight === tallestLabel)
      .map(counterLabelBottomGap));
  });
  const cardStyle = getComputedStyle(list.parentElement);
  const bottomGap = parseFloat(cardStyle.paddingBottom) + rowBottomGaps[rowBottomGaps.length - 1];
  const heading = list.previousElementSibling;
  const topGap = list.classList.contains("kabaneri-grid") ? 0 : heading && !heading.hidden
    ? parseFloat(getComputedStyle(heading).marginBottom)
    : parseFloat(cardStyle.paddingTop);
  const heights = rows.map((row, index) => {
    // 同じ文字サイズならカウント操作で余白が揺れないよう「0」を基準にする。
    const inkHeight = Math.max(...row.items.map(item => {
      const number = item.querySelector(".number");
      return counterTextInk(number, "0").topFromBottom + parseFloat(getComputedStyle(number).paddingBottom);
    }));
    // 最上段はv83の上下余白を維持。2段目以降は直前の小役名の下の
    // 空白を差し引き、既存のrow-gapを見た目の縦間隔の基準にする。
    return Math.max(0, inkHeight + (index === 0 ? bottomGap - topGap : -rowBottomGaps[index - 1]));
  });
  rows.forEach((row, index) => {
    for (const item of row.items) {
      const number = item.querySelector(".number");
      const nextHeight = `${heights[index]}px`;
      if (number.style.height !== nextHeight) number.style.height = nextHeight;
    }
  });
}

// 表示中の同じ小役だけ更新する。別モードにある小役は再描画対象外。
function refreshVisibleCounterNumber(counterData) {
  let updated = false;
  for (const list of [commonCounterList, counterList]) {
    for (const item of list.querySelectorAll(".counter-item")) {
      if (item.dataset.counterId !== counterData.id) continue;
      const button = item.querySelector(".counter");
      const title = item.querySelector(".title");
      if (button && title) {
        const number = item.querySelector(".number");
        const previousSize = number.style.fontSize;
        updateCounterNumber(counterData, button, title.textContent);
        if (previousSize !== number.style.fontSize) balanceCounterSpacing(list);
        updated = true;
      }
    }
  }
  return updated;
}

// 手動横表示でボタンの横幅が変わるため、既存の数字だけ再調整する。
// ボタンそのものを作り直さず、長押し・タップのイベントを維持する。
function resizeCounterNumbers() {
  const counterById = new Map(counters.map(counter => [counter.id, counter]));
  for (const list of [commonCounterList, counterList]) {
    list.querySelectorAll(".counter-item").forEach(item => {
      const data = counterById.get(item.dataset.counterId);
      const button = item.querySelector(".counter");
      const title = item.querySelector(".title");
      if (data && button && title) updateCounterNumber(data, button, title.textContent);
    });
    balanceCounterSpacing(list);
  }
}

// 幅変更後もカウンターのDOMを維持して再調整する。
window.addEventListener("resize", () => requestAnimationFrame(resizeCounterNumbers));

function renderCounterGroup(targetList, groupCounters) {
  targetList.replaceChildren();
  const dedicated = isKabaneriMachine() && targetList === commonCounterList;
  targetList.classList.toggle("kabaneri-grid", dedicated);
  if (dedicated) targetList.appendChild(createKabaneriHeader());
  groupCounters.forEach((counterData, index) => {
    const item = document.createElement("div");
    item.className = "counter-item";
    item.dataset.counterId = counterData.id;

    // 小役名（ボタンの下）
    const title = document.createElement("div");
    title.className = "title";
    title.textContent = counterData.name.trim() || `カウンター ${index + 1}`;
    title.title = title.textContent; // 名前は省略せず、長い場合は折り返して表示する。

    // 数字を大きく表示するカウントボタン
    const counter = document.createElement("button");
    counter.type = "button";
    counter.className = "counter";
    counter.style.backgroundColor = counterData.color;
    counter.style.color = getTextColors(counterData.color).main;
    counter.title = "長押しで数値を編集・リセット";

    // 数値はカウントボタンの外側に置き、数値部分をタップしても加減算しない。
    const number = document.createElement("div");
    number.className = "number";
    number.setAttribute("aria-hidden", "true");

    // 長押しを通常タップと区別する。指を動かしてスクロールしたときは取り消す。
    let holdPointerId = null;
    let holdStartedAt = 0;
    let longPressed = false;
    let pointerMoved = false;
    let pointerStartX = 0;
    let pointerStartY = 0;

    counter.addEventListener("pointerdown", function(event) {
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;

      holdPointerId = event.pointerId;
      holdStartedAt = performance.now();
      longPressed = false;
      pointerMoved = false;
      pointerStartX = event.clientX;
      pointerStartY = event.clientY;
    });

    counter.addEventListener("pointermove", function(event) {
      if (holdPointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY)
          > LONG_PRESS_MOVE_LIMIT) {
        pointerMoved = true;
        holdPointerId = null;
      }
    });

    counter.addEventListener("pointerup", function(event) {
      if (holdPointerId !== event.pointerId) return;
      holdPointerId = null;
      if (Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY)
          > LONG_PRESS_MOVE_LIMIT) {
        pointerMoved = true;
        return;
      }
      if (performance.now() - holdStartedAt < LONG_PRESS_MS) return;
      longPressed = true;
      // タイマーからではなくユーザーの操作中にフォーカスし、
      // iOSでも編集画面を開くと同時に数字キーボードを出せるようにする。
      openCountEditor(counterData);
    });

    function cancelHold(event) {
      if (holdPointerId !== event.pointerId) return;
      holdPointerId = null;
      pointerMoved = true;
    }
    counter.addEventListener("pointercancel", cancelHold);
    counter.addEventListener("pointerleave", cancelHold);

    // iPhone等で長押し時に出るコンテキストメニューを抑止する。
    counter.addEventListener("contextmenu", function(event) {
      event.preventDefault();
    });

    // キーボード操作では通常のclickとして扱う。
    counter.addEventListener("keydown", function(event) {
      if (event.key === "Enter" || event.key === " ") {
        longPressed = false;
        pointerMoved = false;
      }
    });

    // 長押し・スクロール操作後のclickは無視する。
    counter.addEventListener("click", function() {
      if (longPressed || pointerMoved) {
        longPressed = false;
        pointerMoved = false;
        return;
      }

      const before = counterData.count;
      const delta = decrementSwitch.checked ? -1 : 1;
      if (delta === -1 && before === 0) return;
      if (delta === 1 && before >= MAX_COUNT_VALUE) return;
      changeCount(counterData, before + delta, delta === 1 ? "+1" : "-1");
    });

    item.append(number, counter, title);
    targetList.appendChild(item);
    updateCounterNumber(counterData, counter, title.textContent);
  });
  balanceCounterSpacing(targetList);
}

function selectCounterMode(modeId) {
  // モードが1つしかないときは、表示中のタブは操作を受け付けない。
  if (modes.length <= 1 || !modes.some(mode => mode.id === modeId)) return;
  selectedModeId = modeId;
  saveModes();
  renderCounters();
}

function renderCounterModeTabs() {
  counterModeTabs.replaceChildren();
  counterModeTabs.hidden = modes.length === 0;
  if (counterModeTabs.hidden) return;
  modes.forEach(mode => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = mode.name.trim() || "名前なし";
    button.className = "counter-mode-tab";
    button.classList.toggle("active", mode.id === selectedModeId);
    button.setAttribute("aria-pressed", String(mode.id === selectedModeId));
    // 1モード時もタブは表示するが、タップ・クリック・キーボード操作は無効にする。
    button.disabled = modes.length === 1;
    button.addEventListener("click", () => selectCounterMode(mode.id));
    counterModeTabs.appendChild(button);
  });
}

function renderCounters() {
  // 設定画面での編集時には非表示のカウンターを作り直さない。
  // カウンタータブへ戻った時に最新データで再描画する。
  if (mainScreen.hidden) return;
  if (!modes.some(mode => mode.id === selectedModeId)) selectedModeId = modes[0]?.id || null;
  const common = counters.filter(counter => counter.modeId === COMMON_MODE_ID);
  commonCounterArea.hidden = common.length === 0;
  // モードが0件なら共通カウンターの見出しは表示しない（カウンター自体は表示）。
  const commonHeading = commonCounterArea.querySelector(".counter-area-heading");
  if (commonHeading) commonHeading.hidden = modes.length === 0;
  renderCounterGroup(commonCounterList, common);
  renderCounterModeTabs();
  renderCounterGroup(counterList, counters.filter(counter => counter.modeId === selectedModeId));
}

// ===================================
// 長押し：カウントを直接編集、または確認してリセット
// ===================================

let editingCounter = null;

function openCountEditor(counterData) {
  editingCounter = counterData;
  countEditTitle.textContent = isKabaneriMachine() ? kabaneriCounterLabel(counterData) : (counterData.name.trim() || "小役");
  countEditInput.value = String(counterData.count);
  countEditError.hidden = true;
  if (typeof countEditDialog.showModal === "function" && !countEditDialog.open) {
    countEditDialog.showModal();
    countEditInput.focus();
    countEditInput.select();
  }
}

function closeCountEditor() {
  if (countEditDialog.open) countEditDialog.close();
  editingCounter = null;
}

countEditDialog.addEventListener("close", function() {
  editingCounter = null;
});
countEditCancel.addEventListener("click", closeCountEditor);

countEditInput.addEventListener("input", function() {
  countEditInput.value = countEditInput.value.replace(/[^0-9]/g, "").slice(0, 3);
  countEditError.hidden = true;
});

countEditForm.addEventListener("submit", function(event) {
  event.preventDefault();
  if (!editingCounter) return;
  const raw = countEditInput.value.trim();
  // 空欄を保存した場合は、カウント値を0にする。
  const nextCount = raw === "" ? 0 : Number(raw);
  if (!/^\d*$/.test(raw) || !Number.isSafeInteger(nextCount) || nextCount > MAX_COUNT_VALUE) {
    countEditError.textContent = "0〜999の整数を入力してください。";
    countEditError.hidden = false;
    return;
  }
  changeCount(editingCounter, nextCount, "編集");
  closeCountEditor();
});

countEditReset.addEventListener("click", function() {
  if (!editingCounter) return;
  const confirmed = window.confirm(
    `${editingCounter.name.trim() || "小役"}を0にリセットします。\nよろしいですか？`
  );
  if (!confirmed) return;
  changeCount(editingCounter, 0, "リセット");
  closeCountEditor();
});

