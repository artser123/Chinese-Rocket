"use strict";
/* ===================== ถามตอบบทสนทนา (dialogue role-play) =====================
   ข้อมูล: data/dialogues.js → window.DIALOGUES = [{id, icon, th, zh, sc: [{id, th, zh,
     roles: {A: {v, th, zh}, B: {...}}, lines: [[r, zh, py, th], ...]}]}]
   (สร้างด้วย tools/dialogue/build_dialogue_data.py)
   เสียง: audio/dlg/zh/<scenario id>_<NN>.mp3 (VoxCPM2 ตามบทบาท 7 เสียง) และ
          audio/dlg/th/<scenario id>_<NN>.mp3 (SiangTTS) — ไม่มีไฟล์ → TTS
   หัวข้อ: กด ▶ จากต้นบท = อ่านชื่อเรื่องก่อน audio/dlg/intro_zh/<scenario id>.mp3 ("对话：…")
          + audio/dlg/intro_th/<scenario id>.mp3 ("บทสนทนา เรื่อง …") แล้วเว้น DLG_INTRO_GAP_MS ก่อนประโยคแรก
   🔁 เล่นซ้ำ (cr_dlg_repeat): จบบทแล้วเริ่มบทเดิมใหม่เอง (ไม่อ่านชื่อเรื่องซ้ำ) · ⏮/⏭ = บทก่อน/ถัดไปในหมวด
   ⏩ ออโต้ (cr_dlg_auto_next): จบบทแล้วเล่นบทถัดไปในหมวดเอง (อ่านชื่อเรื่องก่อน, จบหมวดวนบทแรก) — เปิดได้ทีละอย่างกับ 🔁
   สามหน้า: หมวด → สถานการณ์ → บทสนทนา (ฟองแชต)
   สามวิธีฝึก: 👂 ฟังทั้งบท / 🗣️ พูดตาม (ฟังแล้วพูดทีละประโยค) / 🎭 สวมบทบาท (เราพูดบทของฝั่งหนึ่ง)
   การตรวจเสียงพูดใช้ของเกมฝึกพูด (spkAlign/spkScore/spkHeardVariants + เกณฑ์ spkStrict) */

const DLG_VOICE_ICON = { young_woman: "👩", young_man: "👨", boss: "👔", woman: "👩‍💼", uncle: "👴", aunt: "👵", child: "🧒" }; // ใช้เฉพาะตอนโหลดรูปไม่ได้
// รูปคนของแต่ละเสียง: icons/people/<เสียง>-<n>.webp (Z-Image) — สลับหน้าตามบท แต่ในบทเดียวกันเป็นคนเดิมเสมอ
const DLG_FACES = { young_woman: 3, young_man: 3, boss: 3, woman: 3, uncle: 2, aunt: 2, child: 2 };
function dlgFaceSrc(v, sceneId) {
  const num = +(/(\d+)$/.exec(sceneId) || [0, 0])[1]; // เลขบท: บทติดกันได้คนละหน้า
  const grp = [...sceneId.replace(/\d+$/, "")].reduce((n, c) => n + c.charCodeAt(0), 0);
  return `icons/people/${v}-${((num + grp) % DLG_FACES[v]) + 1}.webp`;
}
function dlgFace(role, sceneId) {
  // นักศึกษาฝึกงานใช้เสียงเด็ก แต่รูปต้องเป็นวัยทำงาน
  const v = role.v === "child" && /นักศึกษา/.test(role.th) ? "young_woman" : role.v;
  const box = document.createElement("span");
  box.className = "dlg-face";
  if (!DLG_FACES[v]) { box.textContent = DLG_VOICE_ICON[v] || "🙂"; return box; }
  const im = document.createElement("img");
  im.alt = "";
  im.width = im.height = 160;
  im.loading = "lazy";
  im.decoding = "async";
  im.draggable = false;
  im.onerror = () => { box.textContent = DLG_VOICE_ICON[v] || "🙂"; };
  im.src = dlgFaceSrc(v, sceneId);
  box.appendChild(im);
  return box;
}
const DLG_MODE_HINT = {
  listen: "ฟังบทสนทนาต่อเนื่อง — แตะคำจีนเพื่อดูความหมาย",
  shadow: "ฟังทีละประโยค แล้วกด 🎤 พูดตาม",
  role: "เลือกบทบาทของคุณ — ถึงตาคุณให้พูดเป็นภาษาจีนจากคำแปลไทย",
};
const DLG_GAP_MS = 650;
const DLG_INTRO_GAP_MS = 2000;     // เว้นหลังอ่านชื่อเรื่อง ก่อนเริ่มบทสนทนา
const DLG_REPEAT_GAP_MS = 2000;    // เว้นก่อนวนเล่นบทเดิมอีกรอบ

let dlg = null;           // สถานะขณะอยู่ในโหมด (null = ไม่ได้อยู่ในโหมด)
let dlgDict = null;       // ชุดคำศัพท์สำหรับตัดคำ (แตะคำเพื่อดูความหมาย)
let dlgShowPy = localStorage.getItem("cr_dlg_py") !== "off";
let dlgShowTh = localStorage.getItem("cr_dlg_th") !== "off";
let dlgThVoice = localStorage.getItem("cr_dlg_thvoice") !== "off";
let dlgFolded = localStorage.getItem("cr_dlg_fold") === "on"; // ยุบเมนูด้านบนไว้
let dlgRepeat = localStorage.getItem("cr_dlg_repeat") === "on";
let dlgAutoNext = !dlgRepeat && localStorage.getItem("cr_dlg_auto_next") === "on";
// ความเร็วเสียงจีน (เสียงไทยเล่นปกติเสมอ) สำหรับฝึก shadowing
const DLG_SPEED_MIN = 0.5, DLG_SPEED_MAX = 1.5, DLG_SPEED_STEP = 0.1;
const dlgClampSpeed = (v) => Math.min(DLG_SPEED_MAX, Math.max(DLG_SPEED_MIN, Math.round((Number(v) || 1) * 10) / 10));
let dlgSpeed = dlgClampSpeed(localStorage.getItem("cr_dlg_speed"));
let dlgMode = ["listen", "shadow", "role"].includes(localStorage.getItem("cr_dlg_mode")) ? localStorage.getItem("cr_dlg_mode") : "listen";

/* ความคืบหน้าต่อบท: cr_dlg_prog = {scenario id: {shadow: 1, role: 1}}
   บทนับว่า "สำเร็จ" เมื่อพูดผ่านครบทุกประโยคทั้งในโหมดพูดตาม และโหมดสวมบทบาท (ฝั่งใดก็ได้)
   — ฟังจนจบอย่างเดียวไม่นับ (cr_dlg_done เดิมนับจากการฟังจบ จึงไม่ใช้แล้ว) */
const DLG_NEED = ["shadow", "role"];
function dlgProg() {
  try { return JSON.parse(localStorage.getItem("cr_dlg_prog") || "{}") || {}; } catch (e) { return {}; }
}
function dlgIsDone(p) { return !!p && DLG_NEED.every((m) => p[m]); }
function dlgDone() {
  const all = dlgProg();
  return new Set(Object.keys(all).filter((id) => dlgIsDone(all[id])));
}
function dlgMarkMode(id, mode) {
  const all = dlgProg();
  const p = all[id] || (all[id] = {});
  const before = dlgIsDone(p);
  p[mode] = 1;
  localStorage.setItem("cr_dlg_prog", JSON.stringify(all));
  return { done: dlgIsDone(p), first: !before && dlgIsDone(p), p };
}
// ประโยคที่ต้องพูดผ่านในโหมดนี้: พูดตาม = ทุกประโยค / สวมบทบาท = เฉพาะบทของเรา
function dlgNeedLines() {
  const s = dlg.s;
  return s.lines.map((ln, i) => i).filter((i) => dlgMode === "shadow" || s.lines[i][0] === dlg.role);
}

function dlgSegment(zh) {
  if (!dlgDict) {
    dlgDict = new Set();
    for (const lv of Object.keys(typeof VOCAB !== "undefined" ? VOCAB : {}))
      for (const w of VOCAB[lv]) for (const z of String(w[0]).split("｜")) dlgDict.add(z.trim());
    for (const src of categoryVocabSources()) for (const w of src.words) dlgDict.add(String(w[0]).trim());
  }
  return vexSegment(zh, dlgDict);
}

const dlgClipUrl = (lang, sc, i) => `audio/dlg/${lang}/${sc.id}_${String(i + 1).padStart(2, "0")}.mp3`;
const dlgIntroUrl = (lang, sc) => `audio/dlg/intro_${lang}/${sc.id}.mp3`;

/* ---------- หน้าจอ ---------- */
function startDialogueGame() {
  dlg = { view: "groups", g: null, s: null, i: -1, playing: false, wait: false, timer: 0, role: "B", tries: 0, intro: false };
  music.stop();
  switchScreen($("dialogue"));
  dlgRegisterMediaActions();
  dlgShowGroups();
}

function dlgSetView(view) {
  dlg.view = view;
  $("dlgGroups").hidden = view !== "groups";
  $("dlgScenes").hidden = view !== "scenes";
  $("dlgChat").hidden = view !== "chat";
  $("dlgPlayTop").hidden = view !== "chat";
  $("dlgQuitBtn").hidden = view === "chat"; // หน้าอ่านมีแค่ ⬅️ (✖️ อยู่ชิดปุ่มยุบเมนู กดพลาดง่าย)
  dlgSyncMicBar();
  dlgApplyFold();
  $("dialogue").scrollTop = 0;
}

// ยุบ/ขยายเมนูด้านบน (เหลือแค่ตัวเล่น) — มีผลเฉพาะหน้าอ่านบทสนทนา หน้ารายการยังเห็นหัวข้อเสมอ
function dlgApplyFold() {
  const on = dlgFolded && !!dlg && dlg.view === "chat";
  $("dialogue").querySelector(".dlg-top").classList.toggle("folded", on);
  const b = $("dlgFoldBtn");
  b.setAttribute("aria-expanded", String(!on));
  b.title = on ? "ขยายเมนู" : "ยุบเมนู";
  b.setAttribute("aria-label", b.title);
  b.firstElementChild.textContent = on ? "▼" : "▲";
}
function dlgSetFold(on) {
  dlgFolded = on;
  localStorage.setItem("cr_dlg_fold", on ? "on" : "off");
  dlgApplyFold();
}

function dlgShowGroups() {
  dlgStop();
  dlgSetView("groups");
  $("dlgTitle").textContent = "💬 ถามตอบบทสนทนา";
  $("dlgSub").textContent = "เลือกหมวด แล้วเลือกสถานการณ์ที่อยากฝึก";
  const box = $("dlgGroups");
  box.replaceChildren();
  const done = dlgDone();
  for (const g of window.DIALOGUES || []) {
    const n = g.sc.filter((s) => done.has(s.id)).length;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dlg-item dlg-group";
    b.innerHTML = `<span class="dlg-item-icon"></span><span class="dlg-item-text"><b></b><small lang="zh"></small></span><span class="dlg-item-count"></span>`;
    b.querySelector(".dlg-item-icon").textContent = g.icon;
    b.querySelector("b").textContent = g.th;
    b.querySelector("small").textContent = g.zh;
    b.querySelector(".dlg-item-count").textContent = `${n}/${g.sc.length}`;
    b.addEventListener("click", () => { sfx.click(); dlgShowScenes(g); });
    box.appendChild(b);
  }
  if (!box.children.length) box.textContent = "ยังไม่มีข้อมูลบทสนทนา";
}

function dlgShowScenes(g) {
  dlgStop();
  dlg.g = g;
  dlgSetView("scenes");
  $("dlgTitle").textContent = `${g.icon} ${g.th}`;
  $("dlgSub").textContent = `${g.zh} · ${g.sc.length} สถานการณ์`;
  const box = $("dlgScenes");
  box.replaceChildren();
  const done = dlgDone();
  const prog = dlgProg();
  g.sc.forEach((s, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dlg-item dlg-scene" + (done.has(s.id) ? " done" : "");
    b.innerHTML = `<span class="dlg-item-num"></span><span class="dlg-item-text"><b></b><small lang="zh"></small></span><span class="dlg-item-prog"></span><span class="dlg-item-roles"></span>`;
    const p = prog[s.id] || {};
    const pg = b.querySelector(".dlg-item-prog");
    for (const [m, ic, name] of [["shadow", "🗣️", "พูดตาม"], ["role", "🎭", "สวมบทบาท"]]) {
      const t = document.createElement("span");
      t.className = "dlg-prog-mark" + (p[m] ? " ok" : "");
      t.textContent = ic;
      t.title = `${name}: ${p[m] ? "ผ่านแล้ว" : "ยังไม่ผ่าน"}`;
      pg.appendChild(t);
    }
    b.querySelector(".dlg-item-num").textContent = done.has(s.id) ? "✓" : String(k + 1);
    b.querySelector("b").textContent = s.th;
    b.querySelector("small").textContent = s.zh;
    b.querySelector(".dlg-item-roles").append(dlgFace(s.roles.A, s.id), dlgFace(s.roles.B, s.id));
    b.addEventListener("click", () => { sfx.click(); dlgOpenScene(s); });
    box.appendChild(b);
  });
}

function dlgOpenScene(s) {
  if (!crPackRequire("dialogue")) return; // APK: เสียงบทสนทนาเป็นแพ็กเสริม
  dlgStop();
  dlg.s = s;
  dlg.i = -1;
  dlg.scores = [];
  dlg.passed = new Set();
  dlgSetView("chat");
  $("dlgTitle").textContent = s.th;
  // ใต้ชื่อเรื่อง: หมวดที่อยู่ + ลำดับบท (ขึ้นก่อน จึงไม่ถูกตัดบนจอแคบ) แล้วตามด้วยชื่อจีน
  const cat = document.createElement("span");
  cat.className = "dlg-cat";
  cat.textContent = `${dlg.g.icon} ${dlg.g.th} · ${dlg.g.sc.indexOf(s) + 1}/${dlg.g.sc.length}`;
  $("dlgSub").replaceChildren(cat, s.zh);
  dlgRenderChat();
  dlgApplyMode(false);
  dlgPlay(); // เข้าบทแล้วเล่นเองเลย (อ่านชื่อเรื่องก่อน)
}

function dlgRenderChat() {
  const s = dlg.s;
  const box = $("dlgChat");
  box.replaceChildren();
  s.lines.forEach((ln, i) => {
    const role = s.roles[ln[0]];
    const row = document.createElement("div");
    row.className = `dlg-line side-${ln[0]}`;
    row.dataset.i = i;
    row.innerHTML = `<div class="dlg-who"><span class="dlg-ava"></span><span class="dlg-name"></span></div>
      <div class="dlg-bubble"><div class="dlg-zh" lang="zh"></div><div class="dlg-py"></div><div class="dlg-th" lang="th"></div>
      <div class="dlg-result" hidden></div></div>`;
    row.querySelector(".dlg-ava").appendChild(dlgFace(role, s.id));
    row.querySelector(".dlg-name").textContent = role.th;
    renderZhTokens(row.querySelector(".dlg-zh"), [ln[1], ln[2], ln[3], "", dlgSegment(ln[1])], () => dlgPauseForPopup());
    row.querySelector(".dlg-py").textContent = ln[2];
    row.querySelector(".dlg-th").textContent = ln[3];
    // แตะฟอง (นอกคำ) = เล่นประโยคนี้ / เปิดคำที่ซ่อนอยู่ตอนสวมบทบาท
    row.querySelector(".dlg-bubble").addEventListener("click", (e) => {
      if (e.target.closest(".cp-zh-tok")) return;
      if (row.classList.contains("masked")) { row.classList.remove("masked"); return; }
      dlgPause();
      dlg.i = i;
      dlgHighlight(i);
      dlgPlayLine(i, false, null);
    });
    box.appendChild(row);
  });
  dlgApplyToggles();
}

function dlgApplyToggles() {
  const chat = $("dlgChat");
  chat.classList.toggle("no-py", !dlgShowPy);
  chat.classList.toggle("no-th", !dlgShowTh);
  $("dlgPyBtn").setAttribute("aria-pressed", String(dlgShowPy));
  $("dlgThBtn").setAttribute("aria-pressed", String(dlgShowTh));
  $("dlgThVoiceBtn").setAttribute("aria-pressed", String(dlgThVoice));
  $("dlgThVoiceBtn").hidden = dlgMode !== "listen";
  $("dlgSpeedLabel").textContent = `จีน ${dlgSpeed.toFixed(1)}×`;
  $("dlgSpeedLabel").classList.toggle("changed", dlgSpeed !== 1);
  $("dlgSpeedDown").disabled = dlgSpeed <= DLG_SPEED_MIN;
  $("dlgSpeedUp").disabled = dlgSpeed >= DLG_SPEED_MAX;
  const rb = $("dlgRepeatBtn");
  rb.setAttribute("aria-pressed", String(dlgRepeat));
  rb.title = dlgRepeat ? "เล่นซ้ำบทนี้: เปิด (จบแล้ววนกลับไปต้นบท)" : "เล่นซ้ำบทนี้: ปิด";
  const ab = $("dlgAutoBtn");
  ab.setAttribute("aria-pressed", String(dlgAutoNext));
  ab.title = dlgAutoNext ? "เล่นบทถัดไปอัตโนมัติ: เปิด" : "เล่นบทถัดไปอัตโนมัติ: ปิด";
}

function dlgApplyMode(reset = true) {
  localStorage.setItem("cr_dlg_mode", dlgMode);
  document.querySelectorAll(".dlg-mode-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === dlgMode)));
  const roleRow = $("dlgRoleRow");
  roleRow.hidden = dlgMode !== "role";
  if (dlg && dlg.s) {
    roleRow.replaceChildren();
    const lbl = document.createElement("span");
    lbl.className = "dlg-roles-label";
    lbl.textContent = "คุณเล่นเป็น:";
    roleRow.appendChild(lbl);
    for (const k of ["A", "B"]) {
      const r = dlg.s.roles[k];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dlg-chip";
      b.setAttribute("aria-pressed", String(dlg.role === k));
      b.classList.add("dlg-role-chip");
      b.append(dlgFace(r, dlg.s.id), r.th);
      b.addEventListener("click", () => { sfx.click(); dlg.role = k; dlgApplyMode(); });
      roleRow.appendChild(b);
    }
  }
  dlgSyncMicBar();
  dlgApplyToggles();
  const was = !!dlg && dlg.playing;
  if (reset && dlg && dlg.s) {
    dlgPause();
    dlg.i = -1;
    dlg.scores = [];
    dlg.passed = new Set();
    dlgClearMarks();
    dlgSetStatus(`${DLG_MODE_HINT[dlgMode]} — กด ▶ เพื่อเริ่ม`);
  }
  dlgUpdateMasks();
  if (reset && was) dlgPlay(); // เปลี่ยนวิธีฝึก/บทบาทระหว่างเล่น = เริ่มบทใหม่ในแบบนั้นเลย
}

function dlgSyncMicBar() {
  const on = !!dlg && dlg.view === "chat" && dlgMode !== "listen";
  $("dlgMicBar").hidden = !on;
  $("dlgChat").classList.toggle("has-mic", on);
  $("dialogue").querySelector(".dlg-top").classList.toggle("speak", on);
}

function dlgClearMarks() {
  document.querySelectorAll("#dlgChat .dlg-line").forEach((r) => {
    r.classList.remove("active", "pass", "fail");
    const res = r.querySelector(".dlg-result");
    res.hidden = true;
    res.replaceChildren();
  });
  $("dlgHeard").hidden = true;
}

// สวมบทบาท: ซ่อนภาษาจีน/พินอินของบทเรา (ยังไม่ได้พูด) ให้เหลือแต่คำแปลไทยเป็นโจทย์
function dlgUpdateMasks() {
  if (!dlg || !dlg.s) return;
  document.querySelectorAll("#dlgChat .dlg-line").forEach((r) => {
    const i = +r.dataset.i;
    const mine = dlgMode === "role" && dlg.s.lines[i][0] === dlg.role;
    r.classList.toggle("masked", mine && i >= Math.max(0, dlg.i) && !r.classList.contains("pass"));
    r.classList.toggle("mine", dlgMode === "role" && dlg.s.lines[i][0] === dlg.role);
  });
}

function dlgHighlight(i) {
  document.querySelectorAll("#dlgChat .dlg-line").forEach((r) => r.classList.toggle("active", +r.dataset.i === i));
  const row = document.querySelector(`#dlgChat .dlg-line[data-i="${i}"]`);
  if (!row) return;
  const box = $("dialogue");
  const top = $("dialogue").querySelector(".dlg-top").offsetHeight;
  const bar = 0;
  const r = row.getBoundingClientRect();
  const view = box.getBoundingClientRect();
  if (r.top < view.top + top + 8 || r.bottom > view.bottom - bar - 8) {
    box.scrollTo({ top: box.scrollTop + (r.top - view.top) - top - 12, behavior: "smooth" });
  }
}

// who = ตัวละครที่กำลังพูด (ใส่รูปหน้าข้อความ)
function dlgSetStatus(t, who = null) {
  crIconText($("dlgStatus"), t, CR_ICON_BTN_RX);
  if (who && dlg && dlg.s) $("dlgStatus").prepend(dlgFace(who, dlg.s.id), " ");
}

/* ---------- การเล่น ----------
   ใช้ <audio> ตัวเดียวกับโหมดฝึกฟัง (lisPlayMediaItems): ปรับความเร็วแล้วเสียงไม่สูง/ต่ำเพี้ยน (preservesPitch)
   ไฟล์หาย → wordAudio/TTS เอง */
function dlgPlayItems(items, onDone) {
  for (const it of items) {
    // อ่านค่าตอนเริ่มเล่นแต่ละไฟล์ ปรับความเร็วกลางทางจึงมีผลกับประโยคถัดไปด้วย
    if (it.zh) Object.defineProperty(it, "playbackRate", { get: () => dlgSpeed });
  }
  lisPlayMediaItems(items, onDone || (() => {}), (f) => dlgKarFallback(f), () => !!dlg);
}
function dlgStopAudio() { dlgKarStop(); lisStopMedia(); stopSpeech(); }

/* ---------- ตัววิ่งไฮไลต์คำจีน ----------
   เวลาเริ่มของแต่ละตัวอักษรอยู่ใน data/dlg_timing.js (window.DLG_TIME, วัดจากไฟล์เสียงจริง) อ่าน currentTime ของ <audio>
   ทุก 40 ms จึงตรงแม้ปรับความเร็ว; ประโยคที่ไม่มีเวลา = เฉลี่ยตามจำนวนตัวอักษร; เสียงสำรอง (TTS) ใช้ onProgress */
let dlgKar = null; // {i, url, toks, starts: วินาทีที่เริ่มของแต่ละคำ | null, weights, on, timer}
const DLG_HAN = /[\u3400-\u9fff]/g;
function dlgKarStart(i) {
  dlgKarStop();
  const box = document.querySelector(`#dlgChat .dlg-line[data-i="${i}"] .dlg-zh`);
  if (!box) return;
  const toks = [...box.querySelectorAll(".cp-zh-tok")];
  if (!toks.length) return;
  const weights = toks.map((t) => (t.textContent.match(DLG_HAN) || []).length || 1);
  const code = ((window.DLG_TIME || {})[dlg.s.id] || [])[i] || "";
  const total = weights.reduce((a, b) => a + b, 0);
  let starts = null;
  if (code && code.length === total * 2) {
    let at = 0;
    starts = weights.map((w) => { const t = parseInt(code.substr(at * 2, 2), 36) / 100; at += w; return t; });
  }
  dlgKar = { i, url: dlgClipUrl("zh", dlg.s, i), toks, starts, weights, total, on: -1, timer: 0 };
  dlgKar.timer = setInterval(dlgKarTick, 40); // ไม่ใช้ requestAnimationFrame: หยุดเดินเมื่อหน้าต่างถูกบัง
}
function dlgKarStop() {
  if (!dlgKar) return;
  clearInterval(dlgKar.timer);
  dlgKarMark(-1);
  dlgKar = null;
}
function dlgKarMark(k) {
  if (!dlgKar || dlgKar.on === k) return;
  const cls = "sq-karaoke-active";
  if (dlgKar.on >= 0) dlgKar.toks[dlgKar.on].classList.remove(cls);
  if (k >= 0) dlgKar.toks[k].classList.add(cls);
  dlgKar.on = k;
}
function dlgKarAt(f) { // f = สัดส่วนของประโยค 0..1 → คำที่เท่าไร
  let p = f * dlgKar.total, k = 0;
  while (k < dlgKar.weights.length - 1 && p >= dlgKar.weights[k]) p -= dlgKar.weights[k++];
  return k;
}
function dlgKarTick() {
  if (!dlgKar) return;
  const a = lisMediaAudio;
  if ((a.getAttribute("src") || "").endsWith(dlgKar.url)) {
    dlgKar.seen = true;
    if (a.ended) { dlgKarStop(); return; }
    const t = a.currentTime;
    if (dlgKar.starts) {
      let k = -1;
      while (k < dlgKar.starts.length - 1 && t + 0.04 >= dlgKar.starts[k + 1]) k++;
      dlgKarMark(k);
    } else if (a.duration > 0) dlgKarMark(dlgKarAt(Math.min(0.999, Math.max(0, (t - 0.05) / Math.max(0.1, a.duration - 0.15)))));
  } else if (dlgKar.seen && a.getAttribute("src")) { dlgKarStop(); return; } // เปลี่ยนไปเล่นไฟล์อื่นแล้ว (เสียงไทย)
}
function dlgKarFallback(f) { // lisPlayMediaItems ส่งมาเฉพาะช่วงเสียงจีน; ใช้เมื่อเสียงไม่ได้ออกจาก <audio>
  if (!dlgKar || (lisMediaAudio.getAttribute("src") || "").endsWith(dlgKar.url)) return;
  if (f >= 1) dlgKarStop(); else dlgKarMark(dlgKarAt(f));
}
function dlgSetSpeed(v) {
  dlgSpeed = dlgClampSpeed(v);
  localStorage.setItem("cr_dlg_speed", String(dlgSpeed));
  // กำลังเล่นไฟล์จีนอยู่: เปลี่ยนความเร็วทันที
  if (/\/dlg\/(zh|intro_zh)\//.test(lisMediaAudio.src)) {
    lisMediaAudio.defaultPlaybackRate = dlgSpeed;
    lisMediaAudio.playbackRate = dlgSpeed;
  }
  dlgApplyToggles();
}
function dlgPlayLine(i, withTh, onDone) {
  const s = dlg.s, ln = s.lines[i];
  const items = [{ zh: true, url: dlgClipUrl("zh", s, i), tts: [ln[1], "zh-CN"] }];
  if (withTh) items.push({ url: dlgClipUrl("th", s, i), tts: [ln[3], "th-TH"] });
  dlgKarStart(i);
  dlgPlayItems(items, onDone);
}

function dlgSetPlaying(on) {
  dlg.playing = on;
  crIconText($("dlgPlayBtn"), on ? "⏸" : "▶");
  $("dlgPlayBtn").setAttribute("aria-label", on ? "หยุดชั่วคราว" : "เล่น");
  dlgSyncPlayback();
}

/* ---- เล่นต่อเมื่อปิดจอ/ใช้แอปอื่น (โหมดฟังเท่านั้น — พูดตาม/สวมบทบาทต้องเปิดแอปใช้ไมค์) ----
   ใช้บริการเบื้องหลัง + ปุ่มหูฟัง/หน้าล็อกชุดเดียวกับฝึกฟังและพอดแคสต์ (js/10-listen.js)
   รวบคำสั่งไว้ท้ายงานปัจจุบัน: เปลี่ยนบท = หยุดแล้วเล่นทันที ถ้าปิดบริการแล้วเปิดใหม่ตอนแอปอยู่เบื้องหลัง
   Android 12+ จะไม่ยอมให้เปิด เสียงจะหยุดกลางทาง */
let dlgSyncQueued = false;
function dlgSyncPlayback() {
  if (dlgSyncQueued) return;
  dlgSyncQueued = true;
  queueMicrotask(() => { dlgSyncQueued = false; dlgApplyPlayback(); });
}
function dlgApplyPlayback() {
  if (!dlg) return;   // ออกจากโหมดแล้ว quitDialogueGame ปิดให้เอง
  const open = dlg.view === "chat" && !!dlg.s && dlgMode === "listen";
  crSetNativeBackgroundAudio(open && dlg.playing);
  crSetScreenAwake(dlg.playing);
  crSetMediaButtons(open, open && dlg.playing, open ? dlg.s.zh : "", open ? `Chinese Rocket · ${dlg.s.th}` : "");
  if (open && "mediaSession" in navigator && "MediaMetadata" in window) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: dlg.s.zh, artist: dlg.s.th, album: "ถามตอบบทสนทนา" });
      navigator.mediaSession.playbackState = dlg.playing ? "playing" : "paused";
    } catch (e) {}
  }
}
// ปุ่มหูฟัง/หน้าล็อก: APK ส่งมาทาง window.crNativeMediaAction (js/14-reader.js), เว็บใช้ navigator.mediaSession
function dlgMediaAction(name) {
  if (!dlg || dlg.view !== "chat" || !dlg.s || dlgMode !== "listen") return;
  if (name === "play") { if (!dlg.playing) dlgPlay(); }
  else if (name === "pause" || name === "stop") { if (dlg.playing) dlgPause(); }
  else if (name === "nexttrack") dlgSceneStep(1);
  else if (name === "previoustrack") dlgSceneStep(-1);
}
function dlgRegisterMediaActions() {
  if (window.CR_OFFLINE_APP || !("mediaSession" in navigator)) return;
  for (const name of ["play", "pause", "stop", "nexttrack", "previoustrack"]) {
    try { navigator.mediaSession.setActionHandler(name, () => dlgMediaAction(name)); } catch (e) {}
  }
}
// ตัวจับเวลาเดียวของโหมด — dlg.timer เป็น 0 เมื่อไม่มีอะไรรออยู่ (ใช้ตัดสินตอนกู้เสียงที่ค้าง)
function dlgClearTimer() { clearTimeout(dlg.timer); dlg.timer = 0; }
function dlgLater(fn, ms) {
  dlgClearTimer();
  const d = dlg;
  d.timer = setTimeout(() => { d.timer = 0; if (dlg === d) fn(); }, ms);
}

function dlgStop() {
  if (!dlg) return;
  dlgClearTimer();
  dlgRecCancel();
  dlgStopAudio();
  dlg.wait = false;
  dlgSetPlaying(false);
}

// 🔁 กับ ⏩ เปิดพร้อมกันไม่ได้ (อันหนึ่งวนบทเดิม อีกอันไปบทถัดไป) — เปิดอันหนึ่งแล้วอีกอันปิดเอง
function dlgSetRepeat(on) {
  dlgRepeat = on;
  if (on) dlgAutoNext = false;
  dlgSaveEndMode();
}
function dlgSetAutoNext(on) {
  dlgAutoNext = on;
  if (on) dlgRepeat = false;
  dlgSaveEndMode();
}
function dlgSaveEndMode() {
  localStorage.setItem("cr_dlg_repeat", dlgRepeat ? "on" : "off");
  localStorage.setItem("cr_dlg_auto_next", dlgAutoNext ? "on" : "off");
  dlgApplyToggles();
}

function dlgPause() {
  if (!dlg) return;
  dlgStop();
  if (dlg.s && dlg.i >= 0) dlgSetStatus("หยุดไว้ — กด ▶ เพื่อเล่นต่อ");
}

function dlgPlay() {
  if (!dlg || !dlg.s) return;
  dlgSetPlaying(true);
  const fresh = dlg.i < 0 || dlg.i >= dlg.s.lines.length;
  if (fresh) { dlgClearMarks(); dlg.scores = []; dlg.passed = new Set(); dlgIntro(); return; }
  dlgRun(dlg.i);
}

// อ่านชื่อเรื่อง (จีน แล้วไทย "บทสนทนา เรื่อง …") แล้วเว้น 2 วินาทีก่อนประโยคแรก
function dlgIntro() {
  const s = dlg.s;
  dlg.i = -1;
  dlg.intro = true;
  dlgUpdateMasks();
  dlgHighlight(-1);
  $("dialogue").scrollTo({ top: 0, behavior: "smooth" });
  dlgSetStatus(`📢 บทสนทนา เรื่อง ${s.th}`);
  dlgPlayItems([
    { zh: true, url: dlgIntroUrl("zh", s), tts: [`对话：${s.zh}`, "zh-CN"] },
    { url: dlgIntroUrl("th", s), tts: [`บทสนทนา เรื่อง ${s.th}`, "th-TH"] },
  ], () => {
    if (!dlg || dlg.s !== s || !dlg.playing || !dlg.intro) return;
    dlgLater(() => { if (dlg && dlg.intro && dlg.playing) { dlg.intro = false; dlgRun(0); } }, DLG_INTRO_GAP_MS);
  });
}

function dlgRun(i) {
  if (!dlg || !dlg.s || !dlg.playing) return;
  dlgClearTimer();
  dlg.intro = false;
  if (i < 0) i = 0;
  const s = dlg.s;
  if (i >= s.lines.length) { dlgFinish(); return; }
  dlg.i = i;
  dlg.tries = 0;
  dlg.wait = false;
  dlgUpdateMasks();
  dlgHighlight(i);
  $("dlgHeard").hidden = true;
  const ln = s.lines[i];
  const who = s.roles[ln[0]];
  const next = () => { if (dlg && dlg.playing) dlgLater(() => dlgRun(i + 1), DLG_GAP_MS); };
  if (dlgMode === "listen") {
    dlgSetStatus(`${who.th} (${i + 1}/${s.lines.length})`, who);
    dlgPlayLine(i, dlgThVoice, next);
  } else if (dlgMode === "shadow") {
    dlgSetStatus(`ฟังแล้วพูดตาม (${i + 1}/${s.lines.length})`);
    dlgPlayLine(i, false, () => dlgAwaitSpeech());
  } else if (ln[0] === dlg.role) {
    dlgAwaitSpeech();
  } else {
    dlgSetStatus(`${who.th} พูด… (${i + 1}/${s.lines.length})`, who);
    dlgPlayLine(i, false, next);
  }
}

function dlgAwaitSpeech() {
  if (!dlg || !dlg.playing) return;
  dlg.wait = true;
  dlgSetStatus(dlgMode === "role"
    ? "🎭 ถึงตาคุณ — พูดประโยคนี้เป็นภาษาจีน แล้วกด 🎤 (แตะฟองเพื่อดูเฉลย)"
    : "🗣️ กด 🎤 แล้วพูดตามประโยคที่ได้ยิน");
  $("dlgMicBtn").classList.add("ready");
}

// บันทึกผลเมื่อจบบท: คืนข้อความสรุปสำหรับแถบสถานะ
function dlgRecordFinish() {
  const s = dlg.s;
  if (dlgMode === "listen") {
    const p = dlgProg()[s.id] || {};
    if (dlgIsDone(p)) return { msg: "🎧 ฟังจบแล้ว — บทนี้ผ่านแล้ว 🏆", win: false };
    const left = DLG_NEED.filter((m) => !p[m]).map((m) => (m === "shadow" ? "🗣️ พูดตาม" : "🎭 สวมบทบาท"));
    return { msg: `🎧 ฟังจบแล้ว — ฝึก ${left.join(" และ ")} ให้ครบเพื่อผ่านบทนี้`, win: false };
  }
  const need = dlgNeedLines();
  const miss = need.filter((i) => !dlg.passed.has(i)).length;
  const sc = dlg.scores.filter((x) => typeof x === "number");
  const avg = sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null;
  const avgTxt = avg === null ? "" : ` · พูดตรงเฉลี่ย ${avg}%`;
  if (miss) return { msg: `ยังพูดไม่ผ่าน ${miss} ประโยค — ยังไม่นับ${dlgMode === "shadow" ? "พูดตาม" : "สวมบทบาท"}ของบทนี้${avgTxt}`, win: false };
  const r = dlgMarkMode(s.id, dlgMode);
  if (r.first) return { msg: `🏆 ผ่านบทสนทนานี้แล้ว! (พูดตาม + สวมบทบาทครบ)${avgTxt}`, win: true };
  if (r.done) return { msg: `✅ ผ่าน${dlgMode === "shadow" ? "พูดตาม" : "สวมบทบาท"}อีกรอบ${avgTxt}`, win: false };
  const other = dlgMode === "shadow" ? "🎭 สวมบทบาท" : "🗣️ พูดตาม";
  return { msg: `✅ ผ่าน${dlgMode === "shadow" ? "พูดตาม" : "สวมบทบาท"}แล้ว — เหลือ ${other} ก็ผ่านบทนี้${avgTxt}`, win: false };
}

function dlgFinish() {
  const s = dlg.s;
  const res = dlgRecordFinish();
  dlg.i = s.lines.length;
  dlgHighlight(-1);
  const stop = () => {
    dlgSetPlaying(false);
    dlgSetStatus(`${res.msg} · ▶ เล่นอีกครั้ง / ⏭ บทถัดไป`);
  };
  if (!dlgRepeat && !dlgAutoNext) {
    stop();
    if (res.win || dlgMode !== "listen") sfx.correct();
    return;
  }
  dlgSetStatus(`${res.msg} · ${dlgRepeat ? "🔁 เริ่มใหม่อีกรอบ…" : "⏩ กำลังไปบทถัดไป…"}`);
  if (dlgMode !== "listen") (res.win ? sfx.correct : sfx.click)();
  // ดูค่าปุ่มอีกครั้งตอนครบเวลา เพราะกดเปลี่ยนระหว่างรอได้
  dlgLater(() => {
    if (!dlg || dlg.s !== s || !dlg.playing) return;
    if (dlgRepeat) { // วนกลับต้นบทเอง (ไม่อ่านชื่อเรื่องซ้ำ)
      dlgClearMarks();
      dlg.scores = [];
      dlg.passed = new Set();
      dlgRun(0);
    } else if (dlgAutoNext) dlgSceneStep(1); // เปิดบทถัดไปแล้วเล่นต่อ (จบหมวดวนกลับบทแรก)
    else stop();
  }, DLG_REPEAT_GAP_MS);
}

function dlgStep(delta) {
  if (!dlg || !dlg.s) return;
  const n = dlg.s.lines.length;
  // จบบทแล้วกด ⏭ = สถานการณ์ถัดไปในหมวด
  if (delta > 0 && dlg.i >= n) {
    const list = dlg.g ? dlg.g.sc : [];
    const k = list.indexOf(dlg.s);
    if (k >= 0 && k + 1 < list.length) dlgOpenScene(list[k + 1]);
    return;
  }
  const was = dlg.playing;
  dlgStop();
  dlg.intro = false;
  const i = dlg.i < 0 ? 0 : Math.max(0, Math.min(n - 1, dlg.i + delta));
  if (was) { dlgSetPlaying(true); dlgRun(i); }
  else {
    dlg.i = i;
    dlgUpdateMasks();
    dlgHighlight(i);
    if (!(dlgMode === "role" && dlg.s.lines[i][0] === dlg.role)) dlgPlayLine(i, false, null);
    dlgSetStatus(`ประโยค ${i + 1}/${n} — กด ▶ เพื่อเล่นต่อจากตรงนี้`);
  }
}

// ⏮/⏭ บทสนทนาก่อนหน้า/ถัดไปในหมวด (วนรอบ) — ถ้ากำลังเล่นอยู่ ให้เล่นบทใหม่ต่อเลย (เริ่มจากชื่อเรื่อง)
function dlgSceneStep(delta) {
  if (!dlg || !dlg.s || !dlg.g) return;
  const list = dlg.g.sc;
  const k = list.indexOf(dlg.s);
  if (k < 0 || list.length < 2) return;
  dlgOpenScene(list[(k + delta + list.length) % list.length]);
}

// ฟองคำศัพท์เปิด: หยุดไว้ แล้วกลับมาเล่นต่อเมื่อปิด (ใช้กลไกเดียวกับพอดแคสต์/บทอ่าน)
function dlgPauseForPopup() { /* hold จัดการผ่าน crPopupHoldRegister ด้านล่าง */ }
function dlgPopupHold(status = "หยุดไว้ระหว่างดูความหมายคำ") {
  if (!dlg || !dlg.playing) return null;
  const i = dlg.i, waiting = dlg.wait, intro = dlg.intro;
  dlgStop();
  dlgSetStatus(status);
  return () => {
    if (!dlg || !dlg.s || dlg.view !== "chat") return;
    dlgSetPlaying(true);
    if (intro) dlgIntro();
    else if (waiting) { dlg.i = i; dlgAwaitSpeech(); } else dlgRun(i);
  };
}

/* ---------- ตรวจเสียงพูด ---------- */
let dlgRecState = null;     // {kind: "web"|"native"|"whisper", ...}
let dlgNativeReq = null;
let dlgNativeSeq = 0;
let dlgNativeReady = null;

function dlgMicUi(on) {
  $("dlgMicBtn").classList.toggle("listening", on);
  crIconText($("dlgMicBtn"), on ? "⏹ ตรวจ" : "🎤 พูด");
}

function dlgRecCancel() {
  const r = dlgRecState;
  dlgRecState = null;
  dlgMicUi(false);
  if (!r) return;
  if (r.kind === "web") { try { r.rec.abort(); } catch (e) {} }
  if (r.kind === "native") { dlgNativeReq = null; const n = spkNativePlugin(); if (n) n.cancelListening().catch(() => {}); }
  if (r.kind === "whisper") dlgWhisperStop(r, true);
}

function dlgShowHeard(text, label) {
  const h = $("dlgHeard");
  h.hidden = false;
  h.replaceChildren();
  const l = document.createElement("div");
  l.className = "heard-label";
  l.textContent = label;
  const t = document.createElement("div");
  t.lang = "zh";
  t.textContent = text;
  h.append(l, t);
}

function dlgMicClick() {
  if (!dlg || !dlg.s || dlg.view !== "chat") return;
  if (dlgRecState) {
    const r = dlgRecState;
    if (r.kind === "web") { try { r.rec.stop(); } catch (e) {} }
    else if (r.kind === "native") { const n = spkNativePlugin(); if (n) n.stopListening().catch(() => {}); }
    else if (r.kind === "whisper") { dlgRecState = null; dlgWhisperStop(r, false); }
    return;
  }
  if (dlg.i < 0 || dlg.i >= dlg.s.lines.length) {
    // ยังไม่เริ่ม: เริ่มบทแล้วรอให้ถึงตาพูด
    dlgPlay();
    return;
  }
  dlgClearTimer();
  dlgStopAudio();
  if (!dlg.playing) dlgSetPlaying(true);
  dlg.wait = true;
  $("dlgMicBtn").classList.remove("ready");
  if (window.CR_OFFLINE_APP) { dlgRecNative(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || dictMicEngine === "whisper") { dlgRecWhisper(); return; }
  dlgRecWeb(SR);
}

function dlgRecWeb(SR) {
  const rec = new SR();
  rec.lang = "zh-CN";
  rec.continuous = false;
  rec.interimResults = true;
  const st = { kind: "web", rec, text: "" };
  dlgRecState = st;
  dlgMicUi(true);
  dlgShowHeard("", "🎤 กำลังฟัง… พูดภาษาจีนได้เลย");
  const stall = setTimeout(() => {
    if (dlgRecState === st && !st.text) {
      try { rec.abort(); } catch (e) {}
      dlgRecState = null;
      if (dictMicEngine === "google") { dlgMicUi(false); dlgSetStatus("🌐 Google Speech ไม่ตอบสนอง — สลับเป็น 🤖 Whisper ได้ที่หน้าพจนานุกรม"); }
      else dlgRecWhisper();
    }
  }, 7000);
  rec.onresult = (e) => {
    clearTimeout(stall);
    let fin = "", interim = "";
    for (let i = 0; i < e.results.length; i++) {
      if (e.results[i].isFinal) fin += e.results[i][0].transcript;
      else interim += e.results[i][0].transcript;
    }
    st.text = fin;
    dlgShowHeard((fin + interim).trim(), "กำลังฟัง…");
  };
  rec.onerror = (e) => {
    clearTimeout(stall);
    st.err = e.error;
    if (dlgRecState !== st) return;
    if (e.error === "network" && dictMicEngine !== "google") { dlgRecState = null; dlgRecWhisper(); return; }
    if (e.error !== "aborted" && e.error !== "no-speech") dlgSetStatus("⚠️ ใช้ไมโครโฟนไม่ได้ — ตรวจสอบสิทธิ์ไมโครโฟนแล้วลองใหม่");
  };
  rec.onend = () => {
    clearTimeout(stall);
    if (dlgRecState !== st) return;
    dlgRecState = null;
    dlgMicUi(false);
    if (st.text.trim()) dlgEvaluate(st.text.trim());
    else if (!st.err || st.err === "no-speech") { dlgSetStatus("🤔 ไม่ได้ยินเสียงพูด กด 🎤 แล้วลองอีกครั้ง"); $("dlgMicBtn").classList.add("ready"); }
  };
  try { rec.start(); } catch (e) { dlgRecState = null; dlgMicUi(false); }
}

function dlgEnsureNative() {
  const native = spkNativePlugin();
  if (!native) return Promise.resolve(false);
  if (!dlgNativeReady) {
    dlgNativeReady = Promise.all([
      native.addListener("partial", ({ requestId, text }) => {
        if (requestId === dlgNativeReq && text) dlgShowHeard(text, "กำลังฟัง…");
      }),
      native.addListener("result", ({ requestId, text }) => {
        if (requestId !== dlgNativeReq) return;
        dlgNativeReq = null; dlgRecState = null; dlgMicUi(false);
        if (text) dlgEvaluate(text);
        else { dlgSetStatus("🤔 ไม่ได้ยินเสียงพูด กด 🎤 แล้วลองอีกครั้ง"); $("dlgMicBtn").classList.add("ready"); }
      }),
      native.addListener("error", ({ requestId, code }) => {
        if (requestId !== dlgNativeReq) return;
        dlgNativeReq = null; dlgRecState = null; dlgMicUi(false);
        if (code === "NO_MATCH" || code === "NO_SPEECH" || code === "CANCELLED") {
          dlgSetStatus("🤔 ไม่ได้ยินเสียงพูด กด 🎤 แล้วลองอีกครั้ง"); $("dlgMicBtn").classList.add("ready");
        } else if (code === "PERMISSION_DENIED") dlgSetStatus("🚫 ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน");
        else dlgRecWhisper();
      }),
    ]).then(() => true).catch(() => false);
  }
  return dlgNativeReady;
}

async function dlgRecNative() {
  const native = spkNativePlugin();
  if (!native) { dlgRecWhisper(); return; }
  const requestId = "dlg" + (++dlgNativeSeq);
  dlgNativeReq = requestId;
  dlgRecState = { kind: "native" };
  dlgMicUi(true);
  dlgShowHeard("", "🎤 กำลังฟัง… พูดภาษาจีนได้เลย");
  try {
    if (!await dlgEnsureNative()) throw new Error("no listener");
    const av = await native.isAvailable();
    if (!av || !av.available) throw new Error("unavailable");
    await native.startListening({ language: "zh-CN", requestId, online: true });
  } catch (e) {
    if (dlgNativeReq !== requestId) return;
    dlgNativeReq = null; dlgRecState = null; dlgMicUi(false);
    if (e && e.code === "PERMISSION_DENIED") { dlgSetStatus("🚫 ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน"); return; }
    dlgRecWhisper();
  }
}

async function dlgRecWhisper() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { dlgSetStatus("🚫 อุปกรณ์นี้ไม่รองรับการจดจำเสียง"); return; }
  const st = { kind: "whisper", chunks: [] };
  dlgRecState = st;
  dlgMicUi(true);
  dlgSetStatus("⏳ กำลังโหลดโมเดลจดจำเสียงในเครื่อง…");
  try {
    st.asr = await Promise.race([
      loadDictWhisper((p) => {
        if (p.status === "progress" && p.total) dlgSetStatus(`⏳ กำลังโหลดโมเดลเสียง ${Math.round(p.loaded / p.total * 100)}%`);
      }),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 120000)),
    ]);
    if (dlgRecState !== st) return;
    st.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    if (dlgRecState === st) { dlgRecState = null; dlgMicUi(false); dlgSetStatus("โหลดโมเดลเสียงหรือเปิดไมโครโฟนไม่สำเร็จ — กด 🎤 ลองใหม่"); }
    return;
  }
  if (dlgRecState !== st) { st.stream.getTracks().forEach((t) => t.stop()); return; }
  const ac = AC || (AC = newAudioCtx());
  if (ac.state === "suspended") ac.resume();
  st.rate = ac.sampleRate;
  st.src = ac.createMediaStreamSource(st.stream);
  st.proc = ac.createScriptProcessor(4096, 1, 1);
  st.gain = ac.createGain();
  st.gain.gain.value = 0;
  st.proc.onaudioprocess = (e) => st.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  st.src.connect(st.proc); st.proc.connect(st.gain); st.gain.connect(ac.destination);
  st.timer = setTimeout(() => { if (dlgRecState === st) { dlgRecState = null; dlgWhisperStop(st, false); } }, 12000);
  dlgShowHeard("", "🎤 กำลังฟัง (โมเดลในเครื่อง)… พูดแล้วกด ⏹ ตรวจ");
  dlgSetStatus("พูดประโยคภาษาจีน แล้วกด ⏹ ตรวจ (หยุดเองใน 12 วินาที)");
}

async function dlgWhisperStop(st, cancel) {
  clearTimeout(st.timer);
  try { st.proc.disconnect(); st.src.disconnect(); st.gain.disconnect(); } catch (e) {}
  if (st.stream) st.stream.getTracks().forEach((t) => t.stop());
  dlgMicUi(false);
  if (cancel || !st.asr || !st.rate) return;
  const total = st.chunks.reduce((n, c) => n + c.length, 0);
  if (total < st.rate * 0.3) { dlgSetStatus("🤔 เสียงสั้นเกินไป กด 🎤 แล้วพูดอีกครั้ง"); return; }
  const audio = new Float32Array(total);
  let o = 0;
  for (const c of st.chunks) { audio.set(c, o); o += c.length; }
  dlgSetStatus("⏳ กำลังถอดเสียงเป็นข้อความ…");
  try {
    const out = await st.asr(dictResample16k(audio, st.rate), { language: "chinese", task: "transcribe" });
    const text = (out && out.text ? out.text : "").trim();
    if (text) dlgEvaluate(text);
    else dlgSetStatus("🤔 ไม่ได้ยินชัด กด 🎤 แล้วพูดอีกครั้ง");
  } catch (e) { dlgSetStatus("ถอดเสียงไม่สำเร็จ ลองใหม่อีกครั้ง"); }
}

function dlgEvaluate(heardRaw) {
  if (!dlg || !dlg.s || dlg.i < 0 || dlg.i >= dlg.s.lines.length) return;
  const i = dlg.i;
  const ln = dlg.s.lines[i];
  const target = [ln[1], ln[2]];
  const targetPy = spkTargetPinyin(target);
  let ops = null, score = -1;
  for (const v of spkHeardVariants(heardRaw)) {
    if (!normZh(v)) continue;
    const o = spkAlign(v, target, targetPy), sc = spkScore(o);
    if (sc > score) { ops = o; score = sc; }
  }
  dlgShowHeard(heardRaw, "คุณพูดว่า");
  if (!ops) { dlgSetStatus("🤔 ไม่ได้ยินภาษาจีน กด 🎤 แล้วลองอีกครั้ง"); $("dlgMicBtn").classList.add("ready"); return; }
  const rule = SPK_STRICT[spkStrict];
  const ok = rule.pass >= 1 ? ops.every((o) => o.ok) : score >= rule.pass;
  const pct = Math.round(score * 100);
  dlg.tries++;
  const row = document.querySelector(`#dlgChat .dlg-line[data-i="${i}"]`);
  const res = row.querySelector(".dlg-result");
  res.hidden = false;
  res.replaceChildren();
  const chars = document.createElement("div");
  chars.className = "dlg-result-chars";
  chars.lang = "zh";
  for (const o of ops) {
    if (!o.t) continue;
    const sp = document.createElement("span");
    sp.className = o.ok ? (o.hom ? "ok hom" : "ok") : "bad";
    sp.textContent = o.t;
    chars.appendChild(sp);
  }
  const badge = document.createElement("span");
  badge.className = "dlg-pct " + (ok ? "ok" : "bad");
  badge.textContent = `${pct}%`;
  res.append(badge, chars);
  row.classList.remove("masked");
  row.classList.toggle("pass", ok);
  row.classList.toggle("fail", !ok);
  if (ok) {
    dlg.scores[i] = pct;
    dlg.passed.add(i);
    sfx.correct();
    dlg.wait = false;
    dlgSetStatus(`✅ ผ่าน! ตรง ${pct}%`);
    // สวมบทบาท: ฟังประโยคที่ถูกต้องก่อนไปต่อ / พูดตาม: ได้ยินแล้วไปต่อเลย
    const go = () => { if (dlg && dlg.playing && dlg.i === i) dlgLater(() => dlgRun(i + 1), DLG_GAP_MS); };
    if (dlgMode === "role") dlgPlayLine(i, false, go); else go();
  } else {
    sfx.wrong();
    if (dlg.scores[i] === undefined || pct > dlg.scores[i]) dlg.scores[i] = pct;
    dlgSetStatus(`❌ ตรง ${pct}% (ต้อง ${Math.round(rule.pass * 100)}%) — ฟังเสียงที่ถูกแล้วกด 🎤 ลองใหม่ หรือ ⏭ ข้าม`);
    dlgPlayLine(i, false, () => { if (dlg && dlg.i === i) $("dlgMicBtn").classList.add("ready"); });
  }
}

/* ---------- ย้อนกลับ / ออก ---------- */
function quitDialogueGame() {
  dlgStop();
  cpHideWordPopup();
  crSetPlaybackState(false);
  crSetMediaButtons(false, false, "", "");
  dlg = null;
  switchScreen(menuEl);
}

// Back (ปุ่ม ⬅️ และ Android): บทสนทนา (ถามยืนยันก่อน) → รายการสถานการณ์ → รายการหมวด → หน้าแรก
function dlgBack() {
  if (!dlg) return;
  if (backConfirmState) { backConfirmClose(false); return; }
  if (!$("voStrokePopup").hidden) { voCloseStrokes(); return; }
  if (!$("cpWordPopup").hidden) { cpHideWordPopup(); return; }
  if (dlg.view === "chat") {
    backConfirmOpen($("dialogue"), () => { if (dlg) dlgShowScenes(dlg.g); },
      { title: "คุณต้องการออกจากบท\u2060สนทนา...", stay: true });
    return;
  }
  if (dlg.view === "scenes") { dlgShowGroups(); return; }
  quitDialogueGame();
}

$("dlgBackBtn").addEventListener("click", () => { sfx.click(); dlgBack(); });
$("dlgQuitBtn").addEventListener("click", () => { sfx.click(); quitDialogueGame(); });
$("dlgPlayBtn").addEventListener("click", () => {
  sfx.click();
  if (!dlg) return;
  if (dlg.playing) dlgPause(); else dlgPlay();
});
$("dlgPrevBtn").addEventListener("click", () => { sfx.click(); dlgStep(-1); });
$("dlgNextBtn").addEventListener("click", () => { sfx.click(); dlgStep(1); });
$("dlgScPrevBtn").addEventListener("click", () => { sfx.click(); dlgSceneStep(-1); });
$("dlgScNextBtn").addEventListener("click", () => { sfx.click(); dlgSceneStep(1); });
$("dlgRepeatBtn").addEventListener("click", () => { sfx.click(); dlgSetRepeat(!dlgRepeat); });
$("dlgFoldBtn").addEventListener("click", () => { sfx.click(); dlgSetFold(!dlgFolded); });
$("dlgAutoBtn").addEventListener("click", () => { sfx.click(); dlgSetAutoNext(!dlgAutoNext); });
$("dlgSpeedDown").addEventListener("click", () => { sfx.click(); dlgSetSpeed(dlgSpeed - DLG_SPEED_STEP); });
$("dlgSpeedUp").addEventListener("click", () => { sfx.click(); dlgSetSpeed(dlgSpeed + DLG_SPEED_STEP); });
$("dlgSpeedLabel").addEventListener("click", () => { sfx.click(); dlgSetSpeed(1); });
$("dlgMicBtn").addEventListener("click", () => { sfx.click(); dlgMicClick(); });
document.querySelectorAll(".dlg-mode-btn").forEach((b) => b.addEventListener("click", () => {
  sfx.click();
  dlgMode = b.dataset.mode;
  dlgApplyMode(true);
}));
$("dlgPyBtn").addEventListener("click", () => {
  sfx.click(); dlgShowPy = !dlgShowPy; localStorage.setItem("cr_dlg_py", dlgShowPy ? "on" : "off"); dlgApplyToggles();
});
$("dlgThBtn").addEventListener("click", () => {
  sfx.click(); dlgShowTh = !dlgShowTh; localStorage.setItem("cr_dlg_th", dlgShowTh ? "on" : "off"); dlgApplyToggles();
});
$("dlgThVoiceBtn").addEventListener("click", () => {
  sfx.click(); dlgThVoice = !dlgThVoice; localStorage.setItem("cr_dlg_thvoice", dlgThVoice ? "on" : "off"); dlgApplyToggles();
});
crPopupHoldRegister("dialogue", dlgPopupHold);
document.addEventListener("visibilitychange", () => {
  // แอปถูกซ่อนระหว่างฟังเสียงพูด: ยกเลิกไมค์ (ไม่ให้ค้างเปิด)
  if (document.hidden && dlgRecState) dlgRecCancel();
  if (document.hidden || !dlg) return;
  dlgApplyPlayback();   // ระบบปล่อยจอไม่ดับ/บริการเบื้องหลังเองตอนสลับแอป → ขอใหม่
  // สายเข้า/แอปอื่นแย่งเสียง: ไฟล์หยุดกลางคันโดยไม่มี "ended" → อ่านประโยคเดิมใหม่แล้วเดินต่อ
  const a = lisMediaAudio;
  if (dlg.playing && dlgMode === "listen" && !dlg.timer && a.paused && !a.ended && a.getAttribute("src")) {
    if (dlg.intro) dlgIntro(); else dlgRun(dlg.i);
  }
});
