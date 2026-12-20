// 超カバネリ海門専用機種。既存の汎用機種とは別の保存領域を使う。
function kabaneriPreset() {
  return {
  "format": "koyaku-counter-machine-preset",
  "version": 3,
  "machine": {
    "name": "超カバネリ海門",
    "modes": [],
    "counters": [
      {
        "id": "counter-1",
        "modeId": "common",
        "name": "1pt",
        "color": "#920C0C"
      },
      {
        "id": "counter-2",
        "modeId": "common",
        "name": "1pt",
        "color": "#0C920C"
      },
      {
        "id": "counter-3",
        "modeId": "common",
        "name": "1pt",
        "color": "#575757"
      },
      {
        "id": "counter-4",
        "modeId": "common",
        "name": "10pt",
        "color": "#EF3939"
      },
      {
        "id": "counter-5",
        "modeId": "common",
        "name": "10pt",
        "color": "#39EF39"
      },
      {
        "id": "counter-6",
        "modeId": "common",
        "name": "10pt",
        "color": "#D4D4D4"
      },
      {
        "id": "counter-7",
        "modeId": "common",
        "name": "下段ベル",
        "color": "#E7CE13"
      }
    ],
    "calculations": [
      {
        "name": "発光率",
        "displayFormat": "fraction",
        "settingDifferences": [
          "",
          "",
          "",
          "",
          "",
          ""
        ],
        "tokens": [
          {
            "type": "counter",
            "id": "counter-6"
          },
          {
            "type": "op",
            "value": "/"
          },
          {
            "type": "op",
            "value": "("
          },
          {
            "type": "counter",
            "id": "counter-3"
          },
          {
            "type": "op",
            "value": "+"
          },
          {
            "type": "counter",
            "id": "counter-6"
          },
          {
            "type": "op",
            "value": ")"
          }
        ]
      },
      {
        "name": "下段ベル確率",
        "displayFormat": "fraction",
        "settingDifferences": [
          "",
          "",
          "",
          "",
          "",
          ""
        ],
        "tokens": [
          {
            "type": "counter",
            "id": "counter-7"
          },
          {
            "type": "op",
            "value": "/"
          },
          {
            "type": "games"
          }
        ]
      }
    ],
    "displaySettings": {
      "portraitColumns": 3,
      "landscapeColumns": 3,
      "buttonShape": "square",
      "countFontSize": 32
    },
    "type": "kabaneri-kaimon"
  }
};
}

function kabaneriCounterLabel(counter) {
  const i = counters.indexOf(counter);
  return i >= 0 && i < 6 ? `${["無名", "生駒", "発光"][i % 3]} ${counter.name}` : counter.name;
}

function createKabaneriHeader() {
  const header = document.createElement("div");
  header.className = "kabaneri-headers";
  ["無名", "生駒", "発光"].forEach((name, index) => {
    const label = document.createElement(index < 2 ? "button" : "span");
    label.textContent = name;
    if (index < 2) {
      label.type = "button";
      label.setAttribute("aria-label", `${name}のptをメモに記録`);
      label.addEventListener("click", () => requestKabaneriRecord(index));
    }
    header.appendChild(label);
  });
  return header;
}

const kabaneriRecordDialog = document.getElementById("kabaneri-record-dialog");
const kabaneriRecordMessage = document.getElementById("kabaneri-record-message");
let pendingKabaneriRecord = null;
function kabaneriRecordData(index) {
  if (!isKabaneriMachine() || ![0, 1].includes(index)) return null;
  // 固定構成が破損している場合は別の小役を誤ってリセットしない。
  const expected = kabaneriPreset().machine.counters;
  if (modes.length || counters.length !== expected.length || counters.some((c, i) =>
      c.name !== expected[i].name || c.modeId !== expected[i].modeId || c.color !== expected[i].color)) return null;
  const first = counters[index], second = counters[index + 3];
  return { machineId: activeMachineId, index, name: ["無名", "生駒"][index],
    ids: [first.id, second.id], values: [first.count, second.count], total: first.count + second.count * 10 };
}
function requestKabaneriRecord(index) {
  if (kabaneriRecordDialog.open || pendingKabaneriRecord) return;
  const data = kabaneriRecordData(index);
  if (!data) { window.alert("専用機種の構成を確認してください。記録は行っていません。"); return; }
  pendingKabaneriRecord = data;
  kabaneriRecordMessage.textContent = `${data.name}${data.total} をメモに記録し、${data.name}の1pt・10ptをリセットしますか？`;
  kabaneriRecordDialog.returnValue = "cancel";
  kabaneriRecordDialog.showModal();
}
function commitKabaneriRecord(data) {
  const current = kabaneriRecordData(data.index);
  if (!current || JSON.stringify(current) !== JSON.stringify(data)) {
    window.alert("記録対象が変わりました。もう一度操作してください。"); return false;
  }
  const beforeMemo = memoInput.value;
  const nextMemo = beforeMemo + (beforeMemo && !beforeMemo.endsWith("\n") ? "\n" : "") + data.name + data.total;
  const nextCounters = counters.map(c => ({ ...c, count: data.ids.includes(c.id) ? 0 : c.count }));
  // 記録を境界にして、メモを残したまま記録前のptへ戻る事故を防止する。
  const nextHistory = { past: [...countHistory.past, { counterId: data.ids[0], counterName: data.name,
    action: "pt記録", before: data.total, after: 0, at: new Date().toISOString() }], future: [] };
  const serialized = JSON.stringify(nextCounters);
  const changes = [[MEMO_STORAGE_KEY, nextMemo], [STORAGE_KEY, serialized],
    [COUNTER_RECOVERY_KEY, serialized], [HISTORY_STORAGE_KEY, JSON.stringify(nextHistory)]];
  const previous = new Map(), written = [];
  try {
    for (const [key] of changes) previous.set(key, machineStorage.getItem(key));
    for (const [key, value] of changes) { machineStorage.setItem(key, value); written.push(key); }
  } catch (error) {
    let rollbackFailed = false;
    for (const key of written.reverse()) {
      try {
        const value = previous.get(key);
        if (value === null) machineStorage.removeItem(key); else machineStorage.setItem(key, value);
      } catch (restoreError) { rollbackFailed = true; console.error(restoreError); }
    }
    console.error(error);
    window.alert(rollbackFailed ? "保存に失敗し、一部を復元できませんでした。データを確認してください。" : "保存に失敗したため、記録とリセットを中止しました。");
    return false;
  }
  memoInput.value = nextMemo;
  counters.forEach(c => { if (data.ids.includes(c.id)) c.count = 0; });
  countHistory = nextHistory;
  renderCounters(); renderCountHistory(); scrollHistoryToTop();
  return true;
}
kabaneriRecordDialog.addEventListener("cancel", () => { pendingKabaneriRecord = null; });
kabaneriRecordDialog.addEventListener("close", () => {
  const data = pendingKabaneriRecord;
  pendingKabaneriRecord = null;
  if (data && kabaneriRecordDialog.returnValue === "record") commitKabaneriRecord(data);
});
for (const eventName of ["contextmenu", "selectstart", "copy"]) {
  kabaneriRecordDialog.addEventListener(eventName, event => event.preventDefault());
}
document.getElementById("kabaneri-add").addEventListener("click", () => {
  if (!confirmMachineNavigation()) return;
  try { importMachinePreset(validateMachinePreset(kabaneriPreset()), "counter"); }
  catch (error) { console.error(error); window.alert("超カバネリ海門を追加できませんでした。既存の機種は変更していません。"); }
});
