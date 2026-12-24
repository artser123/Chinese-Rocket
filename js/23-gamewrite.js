"use strict";
/* ================= โหมด "เขียนคำ" ของเกมยิงอุกกาบาตและเกมยิงซอมบี้ (ธ.ค. 2026) =================
   ตั้งค่าในหน้าตั้งค่า (#gwRow, gwMode ใน 01-state.js). เปิดแล้วปุ่มเลือกคำ 4 ปุ่มถูกแทนด้วย #gwPanel:
   กรอบเขียน 1 กรอบ (HanziWriter.quiz ตัวเดียวกับ "เขียนในเกม" ของเกมเขียนเป็นประโยค) + คำ/พินอิน/คำแปล
   เป้า = ตัวที่จะถึงก่อนเสมอ (list()[0]) เขียนครบทุกตัวอักษร → api.fire(เป้า) → เป้าถัดไป

   ความเร็ว: เขียนหนึ่งคำนานกว่าแตะปุ่มมาก จึงไม่ใช้ fallSpeed()/zSpeed() แต่ให้เวลาตามจำนวนขีดของคำ (gwNeed)
     e.need = เวลาของคำนี้, e.left = เหลือกี่วินาทีจะถึงพื้น/ถึงรถ = เวลาของคำก่อนหน้าทั้งหมด + ของตัวเอง
     ยิงได้เร็ว → คำที่เหลือขยับเร็วขึ้นให้พอดีเวลาของมัน (gwReplan) ทุกคำจึงมีเวลาอย่างน้อย need นับจากตอนที่ถึงคิว
   เกมส่ง api = { bar, list(), dist(e), enter(e), fire(e), mark?(e, on) } มาให้ gwStart()
     enter = ความเร็วขั้นต่ำตอนยังเข้าจอไม่เต็มตัว (0 = เข้าจอแล้ว) จะได้เห็นเป้าทันที แล้วค่อยช้าลงตามเวลาที่เหลือ */
// วินาที = (base + stroke × ขีด) × ตัวคูณที่ลดจาก 1 → floor ตามจำนวนที่ยิงได้; เกิน GW_LONG คำแล้วลดต่อไปเรื่อย ๆ จนเขียนไม่ทัน (เกมไม่มีวันจบไม่ได้)
const GW_LONG = 40;
const GW_DIFF = {
  easy:   { base: 4.5, stroke: 1.9,  floor: 0.62 },
  medium: { base: 4,   stroke: 1.5,  floor: 0.55 },
  hard:   { base: 3,   stroke: 1.1,  floor: 0.5 },
};
const GW_MIN = 5;              // คำขีดน้อยมาก (一, 人) ก็ให้อย่างน้อยเท่านี้
const GW_ON_SCREEN = 3;        // ตัวบนจอพร้อมกันไม่เกินนี้
const GW_SPAWN = 0.7;          // วินาทีระหว่างการลองปล่อยตัวใหม่ (ปล่อยจริงเมื่อมีระยะห่างพอ)
const GW_BUF = 5, GW_READY = 3;   // เตรียมข้อมูลเส้นขีดล่วงหน้ากี่คำ / หน้าโหลดรอให้มีกี่คำ
const GW_WAIT_MS = 12000;      // โหลดเส้นขีดของคำหนึ่งนานเกินนี้ = เน็ตมีปัญหา

let gwWriter = null;           // HanziWriter ตัวเดียว ใช้ซ้ำทั้งสองเกม (มันผูก listener กับ document ทุกครั้งที่สร้าง)
let gwLevel = null, gwPool = [], gwDeck = [], gwReady = [], gwBusy = false, gwFail = 0, gwRetryAt = 0;

/* ---- คำที่พร้อมเขียน (มีข้อมูลเส้นขีดครบทุกตัวแล้ว) ---- */
const gwHan = (zh) => [...zh.split(/[｜|]/)[0]].filter((c) => /\p{Script=Han}/u.test(c));
function gwPrepare(level) {
  const key = catPrefix() + level;                 // หมวดต่างกันใช้ชื่อระดับซ้ำกันได้ ("all")
  if (gwLevel !== key) {
    gwLevel = key;
    let words = getVocabPool(level);
    if (!words.length) words = getVocabPool("1");
    const seen = new Set();
    gwPool = words.filter((w) => { const k = gwHan(w[0]).join(""); return k && !seen.has(k) && seen.add(k); });
    gwDeck = []; gwReady = [];
  }
  gwFail = 0; gwRetryAt = 0;
  gwFill();
}
async function gwFill() {
  if (gwBusy) return;
  gwBusy = true;
  try {
    while (gwReady.length < GW_BUF && gwPool.length) {
      const level = gwLevel;
      if (!gwDeck.length) gwDeck = shuffle(gwPool.slice());      // ไม่ซ้ำจนครบกอง
      const word = gwDeck.pop(), han = gwHan(word[0]);
      let timer = 0;
      const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("timeout")), GW_WAIT_MS); });
      try { await Promise.race([cpLoadCharData(han), late]); } finally { clearTimeout(timer); }
      if (level !== gwLevel) continue;
      if (han.some((c) => !bombCharData.has(c))) { gwDeck.unshift(word); throw new Error("offline"); }     // โหลดไม่ได้ ≠ ไม่มีข้อมูล
      const data = han.map((c) => bombCharData.get(c));
      if (data.every(Boolean)) gwReady.push({ word, han, strokes: data.reduce((n, d) => n + d.strokes.length, 0) });
      else gwPool = gwPool.filter((w) => w !== word);             // ตัวหายากที่ไม่มีข้อมูลเส้นขีด → ไม่ใช้คำนี้อีก
      gwFail = 0;
    }
  } catch (e) {
    gwFail++;
    gwRetryAt = performance.now() + Math.min(8000, 1000 * gwFail);
  } finally { gwBusy = false; }
}
// ชิ้นที่หน้าโหลดต้องรอ (crLoadGame: job) — ไม่มีเส้นขีด เริ่มเกมไปก็เขียนไม่ได้
const gwLoadItem = () => ({
  name: "เส้นขีดของคำที่จะเขียน", icon: "pen",
  job: { get ok() { return gwReady.length >= Math.min(GW_READY, gwPool.length); }, get busy() { return gwBusy; }, run: gwFill },
});

/* ---- เวลาและความเร็ว ---- */
function gwNeed(strokes, kills) {
  const d = GW_DIFF[difficulty];
  return Math.max(GW_MIN, (d.base + d.stroke * strokes) * (d.floor + (1 - d.floor) * Math.exp(-kills / 25)) / (1 + Math.max(0, kills - GW_LONG) / 80));
}
// คำถัดไปสำหรับตัวที่กำลังจะเกิด (null = ข้อมูลยังไม่มา รอรอบหน้า)
function gwTake() {
  const onScreen = new Set(gw.api.list().map((e) => e.han.join("")));
  const i = gwReady.findIndex((r) => !onScreen.has(r.han.join("")));
  if (i < 0) return null;
  const r = gwReady.splice(i, 1)[0];
  gwFill();
  return r;
}
// ตัวใหม่เข้าคิว: เรียกก่อน push ลงรายการของเกม
function gwJoin(e, r, kills) {
  const last = gw.api.list().pop();
  e.han = r.han;
  e.need = gwNeed(r.strokes, kills);
  e.left = (last ? last.left : 0) + e.need;
  e.speed = Math.max(gw.api.enter(e), gw.api.dist(e) / e.left);
}
function gwReplan() {
  let t = 0;
  for (const e of gw.api.list()) { t += e.need; e.left = Math.min(e.left, t); }
}

/* ---- วงจรของเกม ---- */
function gwStart(mode, api) {
  gwStop();
  if (!gwOn(mode)) return;
  gw = { mode, api, target: null, index: 0, seq: 0, charDone: false, idle: "" };
  api.bar.classList.add("writing");
  api.bar.append($("gwPanel"));
  $("gwPanel").dataset.mode = mode;
  $("gwPanel").hidden = false;
  $("gwStatus").textContent = "";
  gwAim(null);
}
function gwStop() {
  if (!gw) return;
  gw.api.bar.classList.remove("writing");
  gw = null;
  $("gwPanel").hidden = true;
  $("gwPanel").classList.remove("hit", "lost");
  pencilSound.stop();
  if (gwWriter) try { gwWriter.cancelQuiz(); } catch (e) {}
}
// เรียกทุกเฟรมจากลูปของเกม (ไม่เรียกตอนพัก — เขียนตัวสุดท้ายจบพอดีตอนกดพักก็ยังได้ยิงเมื่อเล่นต่อ)
function gwTick(dt, over = false) {
  const list = over ? [] : gw.api.list();
  for (const e of list) {
    e.left = Math.max(0.05, e.left - dt);
    e.speed += (Math.max(5, gw.api.enter(e), gw.api.dist(e) / e.left) - e.speed) * Math.min(1, dt * 4);
  }
  if ((list[0] || null) !== gw.target) {
    if (gw.target) gwFlash("lost");                             // ตัวที่กำลังเขียนถึงพื้นก่อน
    gwAim(list[0] || null);
  } else if (gw.charDone) gwCharDone();
  if (!gw.target && !over) {
    if (!gwReady.length && !gwBusy && performance.now() >= gwRetryAt) gwFill();
    gwIdle(gwReady.length ? "รอเป้าต่อไป…" : gwFail ? "โหลดเส้นขีดไม่ได้ เช็กอินเทอร์เน็ตนะ กำลังลองใหม่…" : "กำลังโหลดเส้นขีด…");
  }
}
function gwIdle(text) {
  if (gw.idle === text) return;
  gw.idle = text;
  $("gwStatus").textContent = text;
}
function gwFlash(cls) {
  const p = $("gwPanel");
  p.classList.remove("hit", "lost");
  void p.offsetWidth;
  p.classList.add(cls);
}

/* ---- เล็งเป้าใหม่ + ตรวจการเขียนทีละตัว ---- */
function gwAim(e) {
  const old = gw.target;
  gw.target = e;
  gw.index = 0;
  gw.charDone = false;
  gw.seq++;
  pencilSound.stop();
  if (gw.api.mark) { if (old) gw.api.mark(old, false); if (e) gw.api.mark(e, true); }
  $("gwPanel").classList.toggle("idle", !e);
  if (!e) {
    if (gwWriter) try { gwWriter.cancelQuiz(); } catch (err) {}
    $("gwChars").replaceChildren();
    $("gwPy").textContent = $("gwTh").textContent = "";
    return;
  }
  gwIdle("");
  $("gwPy").textContent = e.word[1].split(/[｜|]/)[0].trim();
  $("gwTh").textContent = e.word[2] || "";
  gwChar();
}
function gwChips() {
  $("gwChars").replaceChildren(...gw.target.han.map((c, i) => {
    const s = document.createElement("span");
    s.className = "bomb-char" + (i < gw.index ? " done" : i === gw.index ? " current" : "");
    s.textContent = c;
    return s;
  }));
}
function gwFit() {
  const size = $("gwBox").clientWidth;
  if (size && gwWriter) gwWriter.updateDimensions({ width: size, height: size, padding: cpWritePad(size) });
  return size || 160;
}
async function gwChar() {
  const g = gw, seq = ++g.seq, live = () => gw === g && g.seq === seq;
  gwChips();
  if (!gwWriter) {
    const size = gwFit();
    gwWriter = new window.HanziWriter($("gwBox"), {
      width: size, height: size, padding: cpWritePad(size), showCharacter: false, showOutline: true,
      strokeColor: "#203954", outlineColor: "#cbd2db", drawingColor: "#235a86", drawingWidth: 64,
      highlightColor: "#26a477", highlightOnComplete: false, strokeHighlightSpeed: 0.7, strokeFadeDuration: 120,
      charDataLoader: (c) => bombCharData.get(c),
    });
    hwEnhanceWriter(gwWriter);     // ขีดสั้น (จุด/ตะขอ) ติดง่ายขึ้น — ดู js/03-helpers.js
  }
  await gwWriter.setCharacter(g.target.han[g.index]);
  if (!live()) return;
  try { if (cpOutline) gwWriter.showOutline({ duration: 0 }); else gwWriter.hideOutline({ duration: 0 }); } catch (e) {}
  gwWriter.quiz({                  // ค่าเดียวกับ cpWriteChar(): ผิดครั้งแรกมีเส้นเขียวสาธิต ผิด 4 ครั้งผ่านให้ ไม่มีโทษ
    leniency: 1.4, markStrokeCorrectAfterMisses: 4, showHintAfterMisses: 1,
    strokeHighlightSpeed: cpOutline ? 0.7 : 0.35,
    onComplete: () => { if (live()) g.charDone = true; },
  });
}
function gwCharDone() {
  const e = gw.target;
  gw.charDone = false;
  gw.index++;
  if (gw.index < e.han.length) {   // ยังไม่ครบคำ: อ่านตัวที่เพิ่งเขียน (ตัวสุดท้ายอ่านทั้งคำตอนยิงโดน)
    sfx.hit();
    speakChar(e.han[gw.index - 1]);
    gwChar();
    return;
  }
  gwChips();
  gwFlash("hit");
  gw.api.fire(e);
  gwReplan();
  gwAim(gw.api.list()[0] || null);
}

$("gwBox").addEventListener("pointerdown", (e) => pencilSound.start(e));
$("gwBox").addEventListener("pointermove", (e) => pencilSound.move(e));
$("gwBox").addEventListener("pointerleave", stopPencilPointer);
new ResizeObserver(() => { if (gw) gwFit(); }).observe($("gwBox"));

/* ---- หน้าตั้งค่า ---- */
function gwSyncSetup() {
  const on = gameMode in gwMode;
  $("gwRow").style.display = on ? "" : "none";
  if (on) document.querySelectorAll("#gwRow .rq-btn").forEach((b) => {
    const s = b.dataset.gw === gwMode[gameMode];
    b.classList.toggle("selected", s);
    b.setAttribute("aria-pressed", String(s));
  });
  cpSyncSetupUI();                 // แถว "เส้นนำการเขียน" ใช้ร่วมกับเกมเขียนเป็นประโยค
}
$("gwRow").addEventListener("click", (e) => {
  const b = e.target.closest(".rq-btn");
  if (!b || !(gameMode in gwMode)) return;
  sfx.click();
  gwMode[gameMode] = b.dataset.gw;
  localStorage.setItem("cr_fire_" + gameMode, b.dataset.gw);
  gwSyncSetup();
  updateStartBtn();
});
