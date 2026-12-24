"use strict";
/* ================= เกมแข่งรถ (#race) =================
   รถวิ่งเองบนถนน 3 เลน โจทย์อยู่ด้านบน ประตู 3 บานอยู่ข้างหน้า → ขับเข้าประตูที่ตอบถูก
   ป้ายคำตอบใบใหญ่อยู่ล่างจอ (กดด้วยนิ้วโป้ง = ไปเลนนั้น) ข้อความและสีเดียวกับประตูในฉาก
   ผู้เล่นทำอย่างเดียวคือเลือกประตู (ผู้ใช้ขอ 24 ธ.ค. 2026): ถนนโล่ง ไม่มีรถคันอื่น สิ่งกีดขวาง หรือเหรียญ; ไนโตรพุ่งเองเมื่อตอบถูกติดกัน
   ข้อความทุกอย่าง (โจทย์ ผลคำตอบ ผ่านด่าน) อยู่ในป้ายบนใบเดียว (raceCard) — ห้ามวางข้อความลอยกลางจอ มันบังถนนกับประตู
   - ตัววาด 3D: js/21-race3d.js, โมเดล: models/race/*.bin (ปั้นด้วย Blender, tools/race/)
   - ระยะทางในเกม (s) เป็นเมตรตามแนวถนนตรง; โค้ง/เนินเกิดตอนวาดเท่านั้น (raceBend)
   - ผ่านด่าน = ตอบถูกครบ RACE_STAGE ข้อ → พักโจทย์ รถเร่งไนโตรไปลอดซุ้มประตู ข้างหลังซุ้มเป็นฉากใหม่ + ได้หัวใจคืน 1 ดวง */
const RACE_LANE = 3.4, RACE_PIECE = 60, RACE_STAGE = 5, RACE_AHEAD = 5, RACE_SAME = 2;
const RACE_FILE = (id) => `models/race/${id}.bin`;
const RACE_PLACES = { country: "ชนบทกุ้ยหลิน", coast: "ถนนชายทะเล", city: "เมืองนีออน", desert: "หุบเขาทะเลทราย", snow: "ภูเขาหิมะ" };
// steer = ความไวเปลี่ยนเลน, hearts = หัวใจเต็ม, every = ตอบถูกติดกันกี่ข้อไนโตรจึงพุ่ง, mult = คะแนนข้อนั้นคูณเท่าไร
const RACE_CARS = {
  sedan: { name: "รถเก๋ง", paint: [0.95, 0.15, 0.18], steer: 10.5, hearts: 3, every: 3, mult: 3, cam: 1 },
  pickup: { name: "รถกระบะ", paint: [0.10, 0.52, 0.95], steer: 8, hearts: 4, every: 3, mult: 2, cam: 1.08 },
  moto: { name: "มอเตอร์ไซค์", paint: [1, 0.60, 0.08], steer: 15, hearts: 3, every: 2, mult: 2, cam: 0.86 },
};
// v = ความเร็วเริ่ม → สูงสุด (เมตร/วินาที), acc = เร่งขึ้นต่อวินาทีที่เล่น, read = เวลาอ่านต่อข้อ (วินาที) เริ่ม → ต่ำสุด, alike = โอกาสได้ตัวลวงที่คล้ายกัน
const RACE_DIFF = {
  easy: { v0: 20, v1: 38, acc: 0.09, read0: 8.2, read1: 6.2, alike: 0 },
  medium: { v0: 25, v1: 50, acc: 0.14, read0: 5.2, read1: 3.4, alike: 0.35 },
  hard: { v0: 31, v1: 62, acc: 0.20, read0: 4.0, read1: 2.4, alike: 0.75 },
};
const RACE_SHOW = { ok: 1.7, bad: 2.6, listen: 2.2 };     // วินาทีที่ป้ายค้างผลคำตอบไว้ก่อนข้อถัดไป (listen = อย่างน้อยเท่านี้ถ้าข้อต่อไปต้องฟัง)
const RACE_Q = {
  zh: { ask: "คำนี้แปลว่าอะไร?", name: "จีน → ไทย" },
  th: { ask: "ภาษาจีนคือคำไหน?", name: "ไทย → จีน" },
  py: { ask: "พินอินนี้คือตัวไหน?", name: "พินอิน → อักษรจีน" },
  listen: { ask: "ฟังแล้วเลือกคำแปล", name: "ฟังเสียง" },
  mix: { name: "คละทุกแบบ" },
};
const RACE_LANES = [[1, 0.33, 0.55], [1, 0.76, 0.16], [0.22, 0.68, 1]];      // สีประตู ซ้าย กลาง ขวา (ตรงกับ --lane ใน style.css)
const RACE_CONFETTI = [...RACE_LANES, [0.35, 0.85, 0.40], [1, 1, 1], [0.62, 0.38, 0.95]];

const raceSaved = (key, list, def) => { const v = localStorage.getItem(key); return v && v in list ? v : def; };
let raceCar = raceSaved("cr_race_car", RACE_CARS, "sedan");
let raceQType = raceSaved("cr_race_q", RACE_Q, "zh");
let raceLives = localStorage.getItem("cr_race_life") !== "off";   // false = ไม่จำกัดชีวิต: ตอบผิดแค่คอมโบหลุด เล่นได้เรื่อย ๆ จนกด "จบเกม" ในหน้าพัก
let race = null;                   // สถานะเกมที่กำลังเล่น
let raceG = null;                  // ตัววาด 3D (สร้างครั้งเดียว ใช้ซ้ำทุกเกม)
let raceOrder = [], raceOrderFresh = false;
const raceCv = $("raceCanvas"), raceCalm = matchMedia("(prefers-reduced-motion: reduce)");
const raceX = (lane) => (lane - 1) * RACE_LANE;
const raceBestKey = (level = currentLevel, diff = difficulty) => `cr_best_${catPrefix()}${level}_race_${diff}${raceLives ? "" : "_inf"}`;     // ไม่จำกัดชีวิต = เก็บสถิติแยก

/* ---------- คำถาม ---------- */
// คำแปลสั้นพอจะอ่านบนประตู: ตัดวงเล็บ เอาความหมายแรก (สั้นมากก็พ่วงความหมายที่สอง)
const raceSenses = (t) => String(t || "").replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]/g, " ").split(/[,;/、，；|｜]/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
function raceTh(t) {
  const p = raceSenses(t);
  if (!p.length) return String(t || "").trim();
  return p[1] && p[0].length + p[1].length <= 14 ? `${p[0]}, ${p[1]}` : p[0];
}
const raceZh = (w) => zFirst(w[0]), racePy = (w) => zFirst(w[1] || "");
const raceKey = (w) => w[0] + "|" + w[1];
// ใช้เป็นตัวลวงได้ไหม: ต้องไม่ใช่คำพ้องรูป พ้องเสียง หรือแปลซ้ำกับคำตอบ
function raceDiffers(a, b) {
  if (raceZh(a) === raceZh(b) || racePy(a).toLowerCase().replace(/\s/g, "") === racePy(b).toLowerCase().replace(/\s/g, "")) return false;
  const s = new Set(raceSenses(a[2]));
  return !raceSenses(b[2]).some((x) => s.has(x));
}
function raceAlike(a, b) {
  const x = raceZh(a), y = raceZh(b);
  let n = x.length === y.length ? 1 : 0;
  for (const ch of x) if (y.includes(ch)) n += 3;
  if (racePy(a)[0] === racePy(b)[0]) n += 1;
  return n + Math.random();
}
function raceOptions(w, alike) {
  const out = [w];
  for (let guard = 0; out.length < 3 && guard < 60; guard++) {
    let c = pick(race.pool);
    if (Math.random() < alike) {
      let best = -1;
      for (let i = 0; i < 40; i++) { const t = pick(race.pool), k = raceAlike(w, t); if (k > best && out.every((o) => raceDiffers(o, t))) { best = k; c = t; } }
    }
    if (out.every((o) => raceDiffers(o, c) && raceTh(o[2]) !== raceTh(c[2]))) out.push(c);
  }
  for (const c of shuffle([...getVocabPool("1"), ...race.pool.slice(0, 50)])) if (out.length < 3 && out.every((o) => raceDiffers(o, c))) out.push(c);
  return shuffle(out);
}
// คำที่ตอบผิดกลับมาถามใหม่ใน 4 ข้อ; คำอื่นไม่ซ้ำจนครบกอง
function raceNextWord() {
  const i = race.again.findIndex((a) => a.at <= race.asked);
  if (i >= 0) return race.again.splice(i, 1)[0].w;
  if (race.pos >= race.deck.length) { shuffle(race.deck); race.pos = 0; }
  return race.deck[race.pos++];
}
function raceAsk() {
  const d = RACE_DIFF[difficulty], w = raceNextWord();
  const type = race.nextType;
  race.nextType = raceQType === "mix" ? pick(["zh", "th", "py", "listen"]) : raceQType;
  const read = Math.max(d.read1, d.read0 - race.asked * 0.05) + (race.asked ? 0 : 1.6);
  const gate = race.s + Math.min(255, race.cruise * read + Math.max(0, race.v - race.cruise) / 1.8);     // ยังผ่อนจากไนโตรอยู่ = ประตูไกลขึ้น เวลาอ่านเท่าเดิม
  race.asked++;
  const opts = raceOptions(w, d.alike);
  let ok = opts.indexOf(w);
  // คำตอบที่ถูกอยู่เลนเดิมติดกันได้ไม่เกิน RACE_SAME ข้อ ข้อถัดไปย้ายไปหนึ่งในสองเลนที่เหลือ
  if (race.okRun >= RACE_SAME && ok === race.okLane) { const to = (ok + pick([1, 2])) % 3; [opts[ok], opts[to]] = [opts[to], opts[ok]]; ok = to; }
  race.okRun = ok === race.okLane ? race.okRun + 1 : 1;
  race.okLane = ok;
  race.q = { w, type, opts, ok, s0: race.s, gate, state: "ask" };
  raceDrawBoards();
  raceShowQuestion();
  if (type === "listen") raceHear();
}
// เสียงโจทย์ของข้อฟัง (อ่านเฉพาะภาษาจีน)
function raceHear() {
  if (!race || !race.q) return;
  const w = race.q.w, key = wordAudioKey(w[0], w[1]);
  raceEngine.duck(1.6);
  playWordAudio(key, [[key === "了-le" ? "le" : raceZh(w), "zh-CN"]]);
}
const raceOptText = (o, type) => (type === "zh" || type === "listen" ? raceTh(o[2]) : raceZh(o));

/* ---------- เริ่ม / โหลด ---------- */
function raceNewOrder() {
  const last = raceOrder[0];
  raceOrder = shuffle(Object.keys(RACE_PLACES));
  if (raceOrder[0] === last) raceOrder.push(raceOrder.shift());
  raceOrderFresh = true;
}
function raceLoadArt() {
  if (!raceOrderFresh) raceNewOrder();
  crImg(RACE_FILE("cars"));
  crImg(RACE_FILE(raceOrder[0]));
}
function raceLoadItems() {
  const cars = RACE_FILE("cars"), pic = (id) => `icons/race/${id}.webp`;
  const it = (name, id, bin, then) => ({ name, srcs: [[pic(id), 1, 1]], bins: [bin], draw: (c, n) => { crLoadPic(c, n, pic(id)); if (then) then(); } });
  return [
    it(RACE_CARS[raceCar].name, raceCar, cars, () => { if (raceInit()) raceWarm(cars); }),
    it("ประตูคำตอบ", "gate", cars),
    it("ฉาก" + RACE_PLACES[raceOrder[0]], raceOrder[0], RACE_FILE(raceOrder[0]), () => { if (raceInit()) raceWarm(RACE_FILE(raceOrder[0])); }),
    { name: "เสียงเครื่องยนต์และเทอร์โบ", fx: [`${raceCar}-lo`, `${raceCar}-hi`, "turboLoop", "turbo", "blow", "skid", "boom"] },
  ];
}
function raceInit() {
  if (!raceG) { try { raceG = raceRenderer(raceCv); } catch (e) { console.error(e); raceG = null; } }
  return raceG;
}
const raceBin = (file) => { const s = crImgs[file]; return s && s.ok ? s.data : null; };
const raceWarm = (file) => { const b = raceBin(file); if (b) for (const m of Object.values(b.meshes)) raceG.warm(m); };

function startRaceGame(level) {
  currentLevel = level;
  lastStarter = () => startRaceGame(level);
  raceLoadArt();
  crLoadGame("race", raceLoadItems(), () => raceBegin(level));
}
function raceBegin(level) {
  if (!raceInit()) {                                    // เครื่องปิด WebGL ไว้
    exitToSetup("race");
    $("bestScoreLine").textContent = "เครื่องนี้แสดงภาพ 3D ไม่ได้ (WebGL ปิดอยู่) จึงเล่นเกมนี้ไม่ได้";
    return;
  }
  currentLevel = level;
  let pool = getVocabPool(level).filter((w) => w && w[0] && w[2]);
  if (pool.length < 3) pool = getVocabPool("1");
  raceOrderFresh = false;
  race = {
    pool, deck: shuffle([...pool]), pos: 0, again: [], asked: 0, okLane: -1, okRun: 0, done: new Set(), wrong: new Map(),
    nextType: raceQType === "mix" ? pick(["zh", "th", "py"]) : raceQType,
    score: 0, combo: 0, maxCombo: 0, right: 0, lives: raceLives, hearts: raceLives ? RACE_CARS[raceCar].hearts : null, passed: 0,
    s: 0, v: 0, cruise: RACE_DIFF[difficulty].v0, x: 0, xv: 0, lane: 1, yaw: 0, roll: 0, pitch: 0, wheel: 0,
    boost: 0, run: false, stageAt: 0, slow: 1, inv: 0, shake: 0, spin: 0,
    stage: 1, stageRight: 0, order: [...raceOrder], place: raceOrder[0], env: null, mix: 1, arch: null,
    pieces: [], fx: [], shades: [], farPlace: raceOrder[0], q: null, askAt: 0,
    t: 0, elapsed: 0, count: 3.6, lastCount: 9, paused: false, ending: false, endT: 0, lastTime: performance.now(), hint: true, cam: null,
  };
  race.env = race.envTo = raceEnv(race.place);
  for (let i = -2; i <= RACE_AHEAD; i++) racePiece(i);
  race.arch = { s: 34, text: "START", start: true };
  switchScreen($("race"));
  raceResize();
  raceRQ.reset();
  $("racePauseOverlay").classList.remove("show");
  raceHudCache = {};
  $("raceSigns").classList.remove("on");
  $("raceQ").classList.remove("on");
  raceHud();
  stopSpeech();
  music.start("race");
  raceEngine.start(raceCar);
  requestAnimationFrame(raceLoop);
}
const raceEnv = (place) => raceBin(RACE_FILE(place)).meta;
function racePiece(i) {
  const kinds = "abcd", last = race.pieces[race.pieces.length - 1];
  let k = pick(kinds);
  while (last && last.k === k) k = pick(kinds);
  race.pieces.push({ i, k, place: race.place });
}

/* ---------- ความละเอียด ---------- */
const raceRQ = makeRenderQuality("cr_race_quality", () => raceResize());
let raceW = 1, raceH = 1, raceHorizon = 0.31;             // raceHorizon = เส้นขอบฟ้าบนจอ (0 = บนสุด)
function raceResize() {
  raceW = window.innerWidth; raceH = window.innerHeight;
  const k = raceRQ.scale(raceW, raceH);
  raceCv.width = Math.floor(raceW * k); raceCv.height = Math.floor(raceH * k);
  raceFitSigns();
}
window.addEventListener("resize", () => { if (race) raceResize(); });
window.addEventListener("orientationchange", () => setTimeout(() => { if (race) raceResize(); }, 200));

/* ---------- บังคับรถ ---------- */
function raceSteer(dir) { raceGo(race ? race.lane + dir : 1); }
function raceGo(lane) {
  if (!race || race.paused || race.ending || race.count > 0.6) return;
  lane = Math.max(0, Math.min(2, lane));
  if (lane === race.lane) return;
  raceEngine.skid(raceCar, Math.abs(lane - race.lane));
  race.lane = lane;
  if (race.hint) { race.hint = false; $("raceHint").classList.remove("on"); }
  raceMarkLane();
}
// ไนโตรพุ่งเอง (ตอบถูกติดกัน / ผ่านด่าน): "วู้ม" ตอนติด → ไอพ่นค้างใน raceEngine → "ฟี้ว" ตอนหมด (raceUpdate)
function raceNitro(sec) {
  race.boost = Math.max(race.boost, sec);
  race.shake = Math.max(race.shake, 0.25);
  playFx("turbo", 0.42);
}
let raceTouch = null;
raceCv.addEventListener("pointerdown", (e) => {
  if (!race || race.paused) return;
  raceTouch = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  try { raceCv.setPointerCapture(e.pointerId); } catch (err) {}
});
raceCv.addEventListener("pointermove", (e) => {
  const t = raceTouch;
  if (!t || t.id !== e.pointerId) return;
  const dx = e.clientX - t.x;
  if (Math.abs(dx) > (t.moved ? 64 : 26) && Math.abs(dx) > Math.abs(e.clientY - t.y)) { raceSteer(Math.sign(dx)); t.x = e.clientX; t.y = e.clientY; t.moved = true; }     // ลากต่อ = ข้ามอีกเลน
});
raceCv.addEventListener("pointerup", (e) => {
  const t = raceTouch;
  raceTouch = null;
  if (t && t.id === e.pointerId && !t.moved) raceSteer(e.clientX < raceW / 2 ? -1 : 1);
});
raceCv.addEventListener("pointercancel", () => { raceTouch = null; });
document.addEventListener("keydown", (e) => {
  if (!race || !$("race").classList.contains("active") || backConfirmState) return;
  const k = e.key.toLowerCase();
  if (k === "escape" || k === "p") { (race.paused ? $("raceResumeBtn") : $("racePauseBtn")).click(); return; }
  if (race.paused || e.repeat) return;
  if (k === "arrowleft" || k === "a") raceSteer(-1);
  else if (k === "arrowright" || k === "d") raceSteer(1);
  else if (k >= "1" && k <= "3") raceGo(+k - 1);
  else return;
  e.preventDefault();
});
const raceSigns = [...document.querySelectorAll(".rsign")];
raceSigns.forEach((b, i) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); raceGo(i); }));
$("raceHearBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); if (race && !race.paused) raceHear(); });

/* ---------- ป้ายโจทย์ / ป้ายคำตอบ / แถบคะแนน (DOM: เขียนเฉพาะตอนค่าเปลี่ยน) ---------- */
let raceHudCache = {};
function raceSet(key, val, fn) { if (raceHudCache[key] !== val) { raceHudCache[key] = val; fn(val); } }
function raceHud() {
  raceSet("score", race.score, (v) => { $("raceScore").textContent = v; });
  raceSet("combo", race.combo, (v) => { const el = $("raceCombo"); el.textContent = v > 1 ? `คอมโบ ×${v}` : ""; el.classList.remove("bump"); void el.offsetWidth; if (v > 1) el.classList.add("bump"); });
  raceSet("hearts", race.hearts, (v) => crLives($("raceLives"), v, "heart", RACE_CARS[raceCar].hearts));
  raceSet("stage", race.stage, (v) => { $("raceStage").textContent = `ด่าน ${v}`; });
  raceSet("steps", race.stageRight, (v) => { $("raceSteps").style.setProperty("--p", Math.min(1, v / RACE_STAGE)); $("raceSteps").setAttribute("aria-label", `ตอบถูก ${v} จาก ${RACE_STAGE} ข้อของด่านนี้`); });
  raceSet("kmh", Math.round(race.v * 5), (v) => { $("raceKmh").textContent = v; });
}
function raceMarkLane() { raceSigns.forEach((b, i) => b.classList.toggle("on", i === race.lane)); }
// ป้ายบนใบเดียวของเกม: state = ask (โจทย์) / ok / bad (ผลคำตอบ) / stage (ผ่านด่าน); สูงเท่ากันทุกแบบ จึงไม่ลงมาบังถนน
function raceCard(state, { type = "", ask = "", word = "", lang = "zh", py = "", mean = "", hear = false }) {
  const q = $("raceQ");
  q.dataset.state = state; q.dataset.type = type;
  $("raceAsk").textContent = ask;
  $("raceWord").textContent = word; $("raceWord").lang = lang;
  $("racePy").textContent = py;
  $("raceMean").textContent = mean;
  $("raceHearBtn").hidden = !hear;
  q.classList.add("on");
  raceFitCard();
}
function raceShowQuestion() {
  const { w, type, opts } = race.q;
  raceCard("ask", {
    type, ask: RACE_Q[type].ask, hear: type === "listen",
    word: type === "zh" ? raceZh(w) : type === "th" ? raceTh(w[2]) : type === "py" ? racePy(w) : "",
    lang: type === "zh" ? "zh" : type === "th" ? "th" : "zh-Latn", py: type === "zh" ? racePy(w) : "",
  });
  raceSigns.forEach((b, i) => {
    b.className = "rsign";
    b.firstElementChild.textContent = raceOptText(opts[i], type);
    b.firstElementChild.lang = type === "zh" || type === "listen" ? "th" : "zh";
  });
  raceMarkLane();
  raceFitSigns();
  $("raceSigns").classList.add("on");
}
// ย่อตัวหนังสือในป้ายบนให้พอดีบรรทัด (เล็กสุดแล้วยังล้นค่อยตัดบรรทัด)
function raceFitCard() {
  for (const [el, min] of [[$("raceWord"), 18], [$("raceSub"), 14]]) {
    el.style.fontSize = el.style.whiteSpace = "";
    for (let f = parseFloat(getComputedStyle(el).fontSize); f > min && el.scrollWidth > el.clientWidth + 1; ) el.style.fontSize = --f + "px";
    if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = "normal";
  }
}
// ย่อตัวหนังสือให้พอดีป้ายคำตอบ (คำแปลยาวตัดได้หลายบรรทัด)
function raceFitSigns() {
  // ให้ประตูไกล ๆ โผล่ใต้ป้ายโจทย์เสมอ ไม่ว่าจอสูงหรือเตี้ย (กล้องค่อย ๆ เลื่อนตาม)
  const p = $("racePanel"), qb = $("raceQ");
  raceFitCard();
  raceHorizon = Math.max(raceH > raceW ? 0.31 : 0.27, Math.min(0.44, (p.offsetTop + qb.offsetTop + qb.offsetHeight + raceH * 0.04) / raceH));
  if (!race || !race.q) return;
  const box = $("raceSigns"), zh = race.q.type === "th" || race.q.type === "py";
  const max = Math.min(zh ? 50 : 30, box.clientWidth * (zh ? 0.115 : 0.068));
  for (const b of raceSigns) {
    const el = b.firstElementChild;
    let f = max;
    el.style.fontSize = f + "px";
    el.style.overflowWrap = "normal";                    // ย่อก่อน ไม่ตัดกลางคำ (ภาพยนต|ร์); เล็กสุดแล้วยังล้นค่อยยอมตัด
    while (f > 13 && (el.scrollHeight > b.clientHeight - 24 || el.scrollWidth > b.clientWidth - 10)) { f -= 1; el.style.fontSize = f + "px"; }
    if (f <= 13) for (el.style.overflowWrap = ""; f > 9 && el.scrollHeight > b.clientHeight - 24; ) el.style.fontSize = --f + "px";
  }
}
// ป้ายบนประตู 3D: วาดลง canvas ใบละเลน แล้วส่งเป็น texture
const raceBoards = [0, 1, 2].map(() => { const c = document.createElement("canvas"); c.width = 512; c.height = 256; return c; });
const raceArchCv = document.createElement("canvas");
raceArchCv.width = 512; raceArchCv.height = 128;
const RACE_BOARD_H = 206, RACE_ARCH_H = 82;             // ส่วนที่ใช้จริงของ canvas (สูงเต็มต้องเป็นเลขยกกำลังสอง)
let raceBoardVer = 0, raceArchVer = 0;
function raceFitText(c, text, w, h, size, font) {
  // ตัดบรรทัด: ตามช่องว่างก่อน ถ้าคำเดียวยาวเกินค่อยย่อ
  for (; size > 20; size -= 4) {
    c.font = `700 ${size}px ${font}`;
    const lines = [""];
    for (const word of text.match(/[^\s,]+[\s,]*/g) || [text]) {
      const t = lines[lines.length - 1] + word;
      if (c.measureText(t).width > w && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = t;
    }
    if (lines.length * size * 1.18 <= h && lines.every((l) => c.measureText(l).width <= w)) return { size, lines };
  }
  return { size, lines: [text] };
}
function raceDrawBoards() {
  const { opts, type } = race.q;
  raceBoardVer++;
  raceBoards.forEach((cv, i) => {
    const c = cv.getContext("2d"), t = raceOptText(opts[i], type);
    c.clearRect(0, 0, cv.width, cv.height);
    const { size, lines } = raceFitText(c, t, cv.width - 40, RACE_BOARD_H - 18, CR_HAN_RE.test(t) ? 150 : 96, "'Noto Sans','Noto Sans Thai','Noto Sans SC',sans-serif");
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#17204a";
    lines.forEach((l, k) => c.fillText(l.trim(), cv.width / 2, RACE_BOARD_H / 2 + (k - (lines.length - 1) / 2) * size * 1.18 + size * 0.04, cv.width - 24));
  });
}
function raceDrawArch(text) {
  const c = raceArchCv.getContext("2d");
  raceArchVer++;
  c.clearRect(0, 0, raceArchCv.width, raceArchCv.height);
  c.font = "italic 700 62px Kanit, 'Noto Sans Thai', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#d6212c";
  c.fillText(text, 256, 44, 490);
}

/* ---------- ผลของแต่ละประตู ---------- */
function racePass() {
  const q = race.q, lane = Math.max(0, Math.min(2, Math.round(race.x / RACE_LANE) + 1)), ok = lane === q.ok, w = q.w;
  q.state = ok ? "ok" : "bad";
  q.lane = lane;
  q.passT = race.t;
  raceSigns.forEach((b, i) => b.classList.add(i === q.ok ? "ok" : i === lane ? "bad" : "dim"));
  race.passed++;
  let head = "ยังไม่ใช่ คำตอบคือ", clear = false, nitro = false;
  if (ok) {
    race.combo++; race.right++; race.stageRight++;
    race.maxCombo = Math.max(race.maxCombo, race.combo);
    const car = RACE_CARS[raceCar];
    nitro = race.combo % car.every === 0;
    const pts = (100 + 20 * Math.min(race.combo - 1, 10)) * (nitro ? car.mult : 1);
    race.score += pts;
    head = `ถูกต้อง! ${nitro ? `ไนโตร ×${car.mult} ` : ""}+${pts}`;
    if (nitro) raceNitro(1.6);
    race.done.add(raceKey(w));
    sfx.correct();
    raceBurst(lane, true);
    clear = race.stageRight >= RACE_STAGE;
    if (clear) raceOpenStage();
  } else {
    race.combo = 0;
    if (race.lives) race.hearts--;
    race.slow = Math.min(race.slow, 0.55); race.shake = 0.6; race.inv = 1; race.boost = 0;
    const k = raceKey(w), old = race.wrong.get(k);
    race.wrong.set(k, { w, n: old ? old.n + 1 : 1 });
    if (!race.again.some((a) => a.w === w)) race.again.push({ w, at: race.asked + 4 });
    sfx.wrong(); sfx.meteorBoom(0.32);
    raceFlashRed();
    raceBurst(lane, false);
    if (race.lives && race.hearts <= 0) { race.ending = true; race.endT = 2.1; raceEngine.stop(1.2); sfx.damage(); }
  }
  raceCard(ok ? "ok" : "bad", { ask: head, word: raceZh(w), py: racePy(w), mean: raceTh(w[2]) });
  // อ่านคำที่เพิ่งตอบ (ข้อถัดไปเป็นข้อฟัง → อ่านเฉพาะจีน ไม่ให้เสียงชนกัน)
  const wait = nitro ? 640 : 160;                         // เทอร์โบติดก่อน แล้วค่อยอ่านคำ ไม่ให้ทับกัน
  setTimeout(() => {
    if (!race || race.paused) return;
    raceEngine.duck(2.4);
    if (race.nextType === "listen" && !race.ending) { const key = wordAudioKey(w[0], w[1]); playWordAudio(key, [[raceZh(w), "zh-CN"]]); } else speakWordHit(w);
  }, wait);
  const show = Math.max(RACE_SHOW[ok ? "ok" : "bad"], race.nextType === "listen" ? RACE_SHOW.listen : 0);
  race.askAt = clear ? 0 : race.t + show;                // ผ่านด่าน = พักโจทย์ไว้จนลอดซุ้ม
  race.stageAt = clear ? race.t + 1.9 : 0;
  raceHud();
}
function raceOpenStage() {
  const last = race.pieces[race.pieces.length - 1];
  race.arch = { s: (last.i + 1) * RACE_PIECE, text: `ด่าน ${race.stage + 1}` };
  raceDrawArch(race.arch.text);
  const next = race.order[race.stage % race.order.length];
  if (raceBin(RACE_FILE(next))) race.place = next;       // ฉากใหม่เริ่มที่ซุ้ม (ถ้ายังโหลดไม่เสร็จ ใช้ฉากเดิมต่อไปก่อน)
  race.arch.place = race.place;
}
// ป้ายผลคำตอบค้างครู่หนึ่งแล้วเปลี่ยนเป็น "ผ่านด่าน" + รถเร่งไปหาซุ้ม
function raceRunStage() {
  race.run = true;
  $("raceSigns").classList.remove("on");
  raceCard("stage", { ask: `ตอบถูกครบ ${RACE_STAGE} ข้อ`, word: `ผ่านด่าน ${race.stage}!`, lang: "th", mean: `ลอดซุ้มไปด่าน ${race.stage + 1}` });
  raceNitro(1); raceEngine.unduck();
}
function raceEnterStage() {
  race.stage++;
  race.stageRight = 0;
  race.run = false;
  race.stageAt = 0;
  race.askAt = race.t + 1.9;
  const heart = race.lives && race.hearts < RACE_CARS[raceCar].hearts;
  if (heart) race.hearts++;
  race.score += 200;
  $("raceSigns").classList.remove("on");
  raceCard("stage", { ask: `+200 คะแนน${heart ? " และได้หัวใจคืน 1 ดวง" : ""}`, word: `ด่าน ${race.stage}`, lang: "th", mean: RACE_PLACES[race.arch.place] });
  sfx.upgrade();
  for (let i = 0; i < 46; i++) raceFx({ x: rand(-6, 6), y: rand(2, 6.5), s: race.s + rand(6, 16), vx: rand(-3, 3), vy: rand(0, 4), vs: race.v * 0.8, g: 5, life: rand(1, 1.9), r: rand(0.10, 0.2), cell: pick([RQC.star, RQC.disc]), c: pick(RACE_CONFETTI), rot: rand(0, 6), vr: rand(-6, 6) });
  raceFetchNext();
}
// ฉากของด่านถัดไป: โหลดไว้ตั้งแต่ต้นด่าน แล้วทิ้งฉากที่ไม่ใช้แล้ว
function raceFetchNext() { crImg(RACE_FILE(race.order[race.stage % race.order.length])); }
function raceTidy() {
  const next = race.order[race.stage % race.order.length], keep = new Set([next, race.place, ...race.pieces.map((p) => p.place)]);
  const b = raceBin(RACE_FILE(next));
  if (b) { const m = Object.values(b.meshes).find((x) => !raceG.has(x)); if (m) raceG.warm(m); } else if (race.t > 4) raceFetchNext();    // ส่งเข้า GPU ทีละชิ้น ไม่ให้สะดุด
  for (const id of Object.keys(RACE_PLACES)) if (!keep.has(id)) { const o = raceBin(RACE_FILE(id)); if (o) { raceG.drop(Object.values(o.meshes)); crDrop(RACE_FILE(id)); } }
}
function raceFlashRed() {
  const wf = $("raceWrongFlash");
  wf.classList.remove("hide"); wf.classList.add("show");
  setTimeout(() => { wf.classList.remove("show"); wf.classList.add("hide"); }, 90);
}
function raceBurst(lane, ok) {
  const x = raceX(lane), s = race.q.gate + 1;
  for (let i = 0; i < (ok ? 40 : 26); i++) {
    const a = rand(0, 6.28), p = rand(2, 9);
    raceFx({ x: x + Math.cos(a) * 1.2, y: 1.6 + Math.sin(a) * 1.1, s: s + rand(0, 5), vx: Math.cos(a) * p, vy: Math.sin(a) * p + 3, vs: race.v * rand(0.75, 1.05), g: 9, life: rand(0.5, 1.1), r: rand(0.10, 0.24),
      cell: ok ? pick([RQC.star, RQC.star, RQC.disc]) : RQC.disc, c: ok ? pick([[0.45, 1, 0.55], [1, 0.9, 0.35], [1, 1, 1], RACE_LANES[lane]]) : pick([[1, 0.25, 0.25], [0.35, 0.36, 0.45], [1, 0.6, 0.3]]), rot: rand(0, 6), vr: rand(-9, 9), add: ok ? 0.5 : 0 });
  }
  raceFx({ x, y: 1.7, s: s + 2, vs: race.v * 0.95, life: 0.45, r: 1.2, grow: 9, cell: RQC.ring, c: ok ? [0.55, 1, 0.65] : [1, 0.35, 0.3], a: 0.9, add: 0.6, rot: 0 });
}
function raceFx(p) { if (race.fx.length < 230) { p.t = 0; p.vx = p.vx || 0; p.vy = p.vy || 0; p.vs = p.vs || 0; race.fx.push(p); } }

/* ---------- เดินเกม ---------- */
// ทิศที่ถนนเลี้ยว (เรเดียน) มีขอบเขต → ความโค้งบนจอ = อนุพันธ์ของมัน ฉากไกลจึงหมุนตามโค้งพอดี
const raceHeading = (s) => 0.46 * Math.sin(s / 210) + 0.26 * Math.sin(s / 89 + 1);
const raceBend = (s) => [(0.46 / 210 * Math.cos(s / 210) + 0.26 / 89 * Math.cos(s / 89 + 1)) * 0.17, -0.00012 + 0.00020 * Math.sin(s / 240)];

function raceUpdate(dt) {
  const d = RACE_DIFF[difficulty], car = RACE_CARS[raceCar];
  race.t += dt;
  race.shake = Math.max(0, race.shake - dt * 1.4);
  race.inv = Math.max(0, race.inv - dt);
  if (race.count > 0) {                                  // นับถอยหลัง
    race.count -= dt;
    const n = Math.ceil(race.count - 0.6);
    if (n !== race.lastCount) {
      race.lastCount = n;
      const el = $("raceCount");
      if (n >= 1 && n <= 3) { el.textContent = n; beep(440, 0.14, "square", 0.12); } else if (n === 0) { el.textContent = "ไป!"; beep(880, 0.4, "square", 0.12); sfx.raceTurn(); }
      el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    }
    if (race.count <= 0) { $("raceCount").textContent = ""; race.askAt = race.t + 0.5; $("raceHint").classList.toggle("on", race.hint); setTimeout(() => $("raceHint").classList.remove("on"), 5200); }
  }
  if (race.ending) {
    race.endT -= dt;
    race.v *= Math.exp(-dt * 1.7);
    race.spin += dt * 7 * Math.max(0, race.endT - 0.5);
    if (Math.random() < dt * 26) raceFx({ x: race.x + rand(-0.6, 0.6), y: 0.8, s: race.s + 1, vx: rand(-0.6, 0.6), vy: rand(1.4, 2.8), life: rand(0.8, 1.3), r: rand(0.5, 0.8), grow: 1.4, cell: RQC.smoke, c: [0.3, 0.31, 0.36], a: 0.7, rot: rand(0, 6) });
    if (race.endT <= 0) { raceOver(); return; }
  } else if (race.count <= 0.6) {
    if (race.count <= 0) race.elapsed += dt;
    const was = race.boost;
    race.boost = Math.max(race.run ? 0.5 : 0, race.boost - dt);
    if (was > 0 && !race.boost) playFx("blow", 0.24);
    race.slow = Math.min(1, race.slow + dt * 0.42);
    race.cruise = Math.min(d.v1, d.v0 + race.elapsed * d.acc);
    const want = race.run ? Math.max(88, race.cruise * 1.5) : race.cruise * race.slow * (race.boost > 0 ? 1.5 : 1);
    race.v += (want - race.v) * (1 - Math.exp(-dt * (want > race.v ? 2.2 : race.slow < 0.95 ? 7 : 1.8)));
  }
  const step = race.v * dt;
  race.s += step;
  race.wheel += step / 0.37;

  // เลี้ยว: สปริงวิ่งเข้าหาเลนที่เลือก ตัวรถหันและเอียงตามความเร็วข้าง
  const dx = raceX(race.lane) - race.x, k = car.steer;
  race.xv += (dx * k * k - race.xv * 2 * k * 0.86) * dt;
  race.xv = Math.max(-34, Math.min(34, race.xv));
  race.x += race.xv * dt;
  const e = 1 - Math.exp(-dt * 14);
  race.yaw += (-Math.atan2(race.xv, Math.max(12, race.v)) * 0.9 - race.yaw) * e;
  race.roll += ((raceCar === "moto" ? -race.xv * 0.042 : race.xv * 0.011) - race.roll) * e;
  race.pitch += ((race.boost > 0 ? 0.045 : (race.slow < 0.9 ? -0.03 : 0)) - race.pitch) * (1 - Math.exp(-dt * 6));

  // ท่อนถนน
  while (race.pieces.length && (race.pieces[0].i + 1) * RACE_PIECE < race.s - 45) race.pieces.shift();
  while (race.pieces[race.pieces.length - 1].i < Math.floor(race.s / RACE_PIECE) + RACE_AHEAD) racePiece(race.pieces[race.pieces.length - 1].i + 1);
  // ซุ้มด่าน + เปลี่ยนสีท้องฟ้า
  if (race.arch) {
    if (!race.arch.start && race.arch.place && race.envTo !== raceEnv(race.arch.place) && race.arch.s - race.s < 130) { race.envFrom = race.env; race.envTo = raceEnv(race.arch.place); race.envAt = race.s; race.mix = 0; }
    if (!race.arch.done && race.s > race.arch.s) { race.arch.done = true; if (!race.arch.start) raceEnterStage(); }
    if (race.s > race.arch.s + 20) race.arch = null;
  }
  if (race.mix < 1) race.mix = Math.min(1, (race.s - race.envAt) / 150);
  raceTidy();

  // ข้อถัดไป / ผ่านประตู
  if (!race.ending && race.count <= 0) {
    if (race.q && race.q.state === "ask") {
      if (race.s >= race.q.gate - 0.6) racePass();
      else raceSet("dist", Math.round((race.s - race.q.s0) / (race.q.gate - race.q.s0) * 60), (v) => $("raceDist").style.setProperty("--p", v / 60));
    } else if (race.stageAt && race.t >= race.stageAt) { race.stageAt = 0; raceRunStage(); } else if (race.askAt && race.t >= race.askAt) { race.askAt = 0; $("raceSigns").classList.remove("on"); raceAsk(); }
  }

  raceTrails(dt);
  for (let i = race.fx.length - 1; i >= 0; i--) {
    const p = race.fx[i];
    p.t += dt;
    if (p.t >= p.life) { race.fx.splice(i, 1); continue; }
    if (p.g) p.vy -= p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.vs * dt;
    if (p.y < 0.05 && p.g) { p.y = 0.05; p.vy *= -0.4; }
    if (p.vr) p.rot += p.vr * dt;
  }
  // ตอนนับถอยหลังเบิ้ลเครื่องตามจังหวะ 3-2-1 แล้วค้างรอบไว้ก่อนออกตัว
  const beat = race.count - 0.6, u = 1 - beat % 1;
  raceEngine.set({ v: race.v, boost: race.boost > 0, load: race.slow < 0.95 ? 0 : race.v < race.cruise * 0.93 ? 1 : 0.4, rev: beat <= 0 ? -1 : beat > 3 ? 0 : beat < 1 ? 0.45 + 0.3 * u : u < 0.42 ? 0.55 : 0.06 });
  raceSet("beat", Math.min(1, 0.45 + race.combo * 0.05 + (race.boost > 0 ? 0.3 : 0)), (v) => music.setIntensity(v));
  raceHud();
}
// ควันยางตอนเลี้ยวแรง + ไฟไนโตร
function raceTrails(dt) {
  const m = raceBin(RACE_FILE("cars")).meta[raceCar], c = Math.cos(race.yaw), n = Math.sin(race.yaw);
  if (Math.abs(race.xv) > 9 && Math.random() < dt * 40) for (const q of m.wx ? [-m.wx, m.wx] : [0]) raceFx({ x: race.x + q, y: 0.15, s: race.s + m.wy[0], vx: -race.xv * 0.12, vy: 0.8, vs: race.v * 0.25, life: 0.42, r: 0.26, grow: 1.7, cell: RQC.smoke, c: [0.95, 0.96, 1], a: 0.42, rot: rand(0, 6) });
  if (race.boost > 0) for (const [ex, ey, el] of m.ex) for (let i = 0; i < 2; i++) {
    raceFx({ x: race.x + ex * c + el * n, y: ey, s: race.s - el - rand(0, 0.5), vx: rand(-0.5, 0.5), vy: rand(-0.2, 0.6), vs: race.v - rand(9, 15), life: rand(0.10, 0.2), r: rand(0.18, 0.32), grow: -0.8, cell: RQC.soft, c: pick([[0.35, 0.8, 1], [0.55, 0.9, 1], [1, 0.75, 0.3]]), a: 1, add: 1, rot: 0 });
  }
}

/* ---------- วาด ---------- */
const raceMixEnv = (a, b, t) => {
  if (t >= 1 || !a) return b;
  const o = {};
  for (const k of Object.keys(b)) o[k] = Array.isArray(b[k]) ? b[k].map((v, i) => a[k][i] + (v - a[k][i]) * t) : a[k] + (b[k] - a[k]) * t;
  return o;
};
function raceDraw() {
  const G = raceG;
  if (G.lost) return;
  const cars = raceBin(RACE_FILE("cars")), M = cars.meshes, tall = raceH > raceW * 1.05, car = RACE_CARS[raceCar], meta = cars.meta;
  const fast = Math.min(1, race.v / 62), env = race.env = raceMixEnv(race.envFrom, race.envTo, race.mix);
  // กล้อง: ตามหลังรถ เลื่อนตามเลน 70 %, เร็วขึ้น = มุมกว้างขึ้น; ตอนนับถอยหลังวนจากหน้ารถมาข้างหลัง
  const boost = race.boost > 0 ? Math.min(1, race.boost * 2) : 0, mv = raceCalm.matches ? 0.3 : 1;
  const c = race.cam || (race.cam = { x: 0, fov: 0, hz: raceHorizon });
  c.hz += (raceHorizon - c.hz) * 0.06;
  c.x = race.x * (tall ? 0.8 : 0.6);
  c.fov += ((tall ? 1.22 : 0.92) + fast * 0.13 + boost * 0.16 * mv - c.fov) * (c.fov ? 0.08 : 1);
  let cy = (tall ? 4.4 : 3.7) * car.cam, cz = (tall ? 7.7 : 8.2) * car.cam, yaw = 0, pitch = -Math.atan((1 - 2 * c.hz) * Math.tan(c.fov / 2)), cx = c.x;
  if (race.count > 0.6) {
    const t = Math.min(1, (race.count - 0.6) / 3), q = t * t * (3 - 2 * t), a = q * 2.7;
    const r = cz * (1 - q * 0.22);
    cx = Math.sin(a) * r; cz = Math.cos(a) * r; cy = cy * (1 - q * 0.62); yaw = a; pitch = pitch * (1 - q * 0.5);
  }
  const sh = (race.shake * 0.35 + boost * 0.035 + fast * 0.008) * mv;
  const cam = { x: cx + rand(-sh, sh), y: cy + rand(-sh, sh), z: cz, yaw, pitch, roll: -race.xv * 0.0022 * mv, fov: c.fov };
  const bend = race.count > 0.6 ? [0, -0.0001] : raceBend(race.s), head = raceHeading(race.s), S = race.s;
  G.begin(cam, env, bend, raceCv.width, raceCv.height);

  for (const p of race.pieces) { const b = raceBin(RACE_FILE(p.place)); if (b) G.draw(b.meshes[p.k], RM.trs(0, 0, S - p.i * RACE_PIECE)); }
  const q = race.q, zg = q ? S - q.gate : 99;
  // ลอดแล้วประตูดีดขึ้นฟ้า ไม่ให้ป้ายบังกล้อง (ประตูที่เลือกหายไปพร้อมประกาย)
  const up = q && q.state !== "ask" ? race.t - q.passT : 0;
  if (q && zg < 6 && zg > -285 && up < 0.5) RACE_LANES.forEach((p, i) => { if (!up || i !== q.lane) G.draw(M.gate, RM.trs(raceX(i), up * 14 + 110 * up * up, zg, 0, 0, up * (i - 1) * -1.4), { paint: p }); });
  if (race.arch) G.draw(M.arch, RM.trs(0, 0, S - race.arch.s));
  const blink = race.inv > 0 && !race.ending && Math.floor(race.t * 14) % 2 === 0;
  const bounce = Math.sin(race.s * 0.9) * 0.012 * fast + (race.boost > 0 ? rand(-0.012, 0.012) : 0);
  raceVehicle(G, M, meta, raceCar, race.x, bounce, 0, race.yaw + race.spin, race.pitch, race.roll, race.wheel, { paint: car.paint, flash: blink ? 0.45 : 0, brake: race.slow < 0.95 ? 1 : 0.15 }, race.xv);

  if (race.mix >= 0.5) race.farPlace = Object.keys(RACE_PLACES).find((id) => raceEnvOf(id) === race.envTo) || race.farPlace;   // ภูเขาไกลสลับตอนครึ่งทาง
  const ring = raceBin(RACE_FILE(race.farPlace));
  if (ring) G.draw(ring.meshes.far, RM.trs(cam.x + bend[0] * 81000, bend[1] * 81000, cam.z, head), { fog: false, flat: true });
  G.sky(race.t, -head - yaw);

  raceQuads(G, zg, q, S, boost, fast, bend);
  if (q && q.state === "ask" && zg > -200) raceBoards.forEach((cv, i) => G.label("g" + i, cv, raceBoardVer, raceX(i), 3.38, zg + 0.24, 2.96, 1.19, RACE_BOARD_H / 256));
  if (race.arch) { if (race.arch.start && !raceArchVer) raceDrawArch("START"); G.label("arch", raceArchCv, raceArchVer, 0, 6.55, S - race.arch.s + 0.52, 8.6, 1.38, RACE_ARCH_H / 128); }
}
const raceEnvOf = (place) => { const b = raceBin(RACE_FILE(place)); return b && b.meta; };
function raceVehicle(G, M, meta, kind, x, y, z, yaw, pitch, roll, spin, o, xv = 0) {
  const m = meta[kind], B = RM.trs(x, y, z, yaw, pitch, roll);
  G.draw(M[kind], B, o);
  for (const wy of m.wy) for (const wx of m.wx ? [-m.wx, m.wx] : [0])
    G.draw(M[m.wheel], RM.mul(B, RM.trs(wx, m.wr, -wy, wy > 0 ? Math.max(-0.45, Math.min(0.45, -xv * 0.045)) : 0, -spin)));
  if (y < 3) race.shades.push([x, z, m.w * 0.66, m.len * 0.56, yaw, 0.55 - Math.min(0.4, y * 0.15)]);
}
function raceQuads(G, zg, q, S, boost, fast, bend) {
  for (const [x, z, w, l, yaw, a] of race.shades) G.decal(x, z, w, l, yaw, RQC.shadow, 0.04, 0.04, 0.12, a);
  race.shades.length = 0;
  // ม่านแสงในประตู
  if (q && q.state === "ask" && zg > -285) RACE_LANES.forEach((c, i) => {
    const p = 0.34 + 0.08 * Math.sin(race.t * 5 + i);
    G.quad(raceX(i), 1.5, zg, 1.38, 0, 0, 0, 1.32, 0, RQC.veil, c[0], c[1], c[2], p, 0.45);
  });
  for (const p of race.fx) {
    const k = p.t / p.life, r = Math.max(0.01, p.r * (1 + (p.grow || 0) * k));
    G.puff(p.x, p.y, S - p.s, r, p.rot, p.cell, p.c[0], p.c[1], p.c[2], (p.a || 1) * Math.min(1, (1 - k) * 2.2), p.add || 0);
  }
  // เส้นความเร็ว
  const lines = Math.round((boost * 26 + Math.max(0, fast - 0.45) * 22));
  for (let i = 0; i < lines; i++) {
    const h = (i * 0.618 + 0.13) % 1, a = h * Math.PI * 1.1 - 0.05 * Math.PI, r = 5.4 + (i * 0.37 % 1) * 5, z = 6 - ((i * 13.7 + race.s * 1.6) % 74);
    const x = Math.cos(a) * r * 1.15, y = Math.sin(a) * r + 0.4;
    if (y > 0.2) G.quad(x + race.x * 0.6, y, z, -Math.sin(a) * 0.035, Math.cos(a) * 0.035, 0, 0, 0, -(2.4 + boost * 3), RQC.streak, 1, 1, 1, 0.20 + boost * 0.35, 0.8);
  }
  // บรรยากาศของฉาก: หิมะ กลีบดอกไม้ ฝุ่นทราย
  const air = { snow: [70, 1, 1, 1, 0.055, 2.2], country: [16, 1, 0.72, 0.84, 0.07, 0.8], desert: [18, 1, 0.80, 0.55, 0.05, 0.3], city: [0], coast: [0] }[race.farPlace];
  for (let i = 0; i < air[0]; i++) {
    const f = (k) => { const v = Math.sin(i * k) * 4375.5; return v - Math.floor(v); };
    const x = ((f(12.9) * 26 + race.t * (0.6 + f(3.1)) - race.x * 0.4) % 26 + 26) % 26 - 13, y = ((f(78.2) * 9 - race.t * air[5] * (0.7 + f(5.3) * 0.6)) % 9 + 9) % 9, z = 5 - ((f(37.7) * 46 + S) % 46);
    G.puff(x, y, z, air[4] * (0.7 + f(9.1) * 0.8), i, RQC.soft, air[1], air[2], air[3], 0.9, 0);
  }
  // ไฟท้าย/ไฟหน้าฟุ้งตอนกลางคืน
  if (race.env.stars > 0.5) {
    const m = raceBin(RACE_FILE("cars")).meta[raceCar], wx = m.wx ? 0.58 : 0;
    for (const sx of wx ? [-wx, wx] : [0]) G.puff(race.x + sx, m.wx ? 0.72 : 1.02, m.len / 2 + 0.08, 0.55, 0, RQC.soft, 1, 0.12, 0.10, 0.55, 1);
    G.decal(race.x, -11, 2.4, 9, 0, RQC.soft, 1, 0.95, 0.75, 0.24, 1);
  }
  G.flush();
}
function raceLoop(t) {
  if (!race) return;
  const dtMs = Math.max(0, t - race.lastTime);           // เฟรมแรกอาจมีเวลาก่อน performance.now() ตอนเริ่ม → ห้ามติดลบ
  race.lastTime = t;
  raceRQ.frame(dtMs, race.paused || race.ending);
  if (!race.paused) raceUpdate(Math.min(dtMs / 1000, 0.05));
  if (!race) return;
  if (!race.paused || !race.still) raceDraw();           // พักเกม = วาดค้างไว้เฟรมเดียว ไม่กินไฟ
  race.still = race.paused;
  requestAnimationFrame(raceLoop);
}

/* ---------- พัก / จบ / ออก ---------- */
function raceOver() {
  const r = race;
  race = null;
  music.stop(); stopSpeech(); raceEngine.stop();
  sfx.over();
  $("racePauseOverlay").classList.remove("show");
  $("raceWrongFlash").classList.remove("show");
  $("raceHint").classList.remove("on");
  showGameOver(r.lives ? "หมดหัวใจ!" : "จบเกม!", r.score,
    `ตอบถูก ${r.right}/${r.passed} ข้อ • ด่าน ${r.stage} • คอมโบสูงสุด ×${r.maxCombo} • ${levelDisplayName(currentLevel)} • ${DIFF[difficulty].label}${r.lives ? "" : " • ไม่จำกัดชีวิต"}`,
    raceBestKey(), { mode: "race", review: [...r.wrong.values()].sort((a, b) => b.n - a.n).map((x) => x.w) });
  raceNewOrder();                                        // เตรียมฉากแรกของรอบหน้า + ทิ้งฉากที่เพิ่งเล่น
  for (const id of raceOrder.slice(1)) raceDropPlace(id);
  raceLoadArt();
}
function raceDropPlace(id) { const b = raceBin(RACE_FILE(id)); if (b) { if (raceG) raceG.drop(Object.values(b.meshes)); crDrop(RACE_FILE(id)); } }
function racePause() {
  if (!race || race.paused) return;
  race.paused = true;
  music.pause(); raceEngine.stop(); stopSpeech();
  $("raceEndBtn").hidden = race.lives || race.ending;     // มีหัวใจ = เกมจบเอง ไม่ต้องมีปุ่มนี้
  $("racePauseOverlay").classList.add("show");
}
$("racePauseBtn").addEventListener("click", () => { if (race && !race.paused) { sfx.click(); racePause(); } });
$("raceResumeBtn").addEventListener("click", () => {
  if (!race) return;
  race.paused = false;
  race.lastTime = performance.now();
  music.resume();
  if (!race.ending) raceEngine.start(raceCar);
  sfx.click();
  $("racePauseOverlay").classList.remove("show");
});
$("raceEndBtn").addEventListener("click", () => { if (race) { sfx.click(); raceOver(); } });
$("raceQuitBtn").addEventListener("click", () => {
  sfx.click();
  if (race) saveBest(raceBestKey(), race.score);
  race = null;
  music.stop(); stopSpeech(); raceEngine.stop();
  $("racePauseOverlay").classList.remove("show");
  $("raceWrongFlash").classList.remove("show");
  $("raceHint").classList.remove("on");
  Object.keys(RACE_PLACES).forEach(raceDropPlace);
  exitToSetup("race");
  updateBestLine();
});
$("raceMuteBtn").addEventListener("click", () => toggleMute());
document.addEventListener("visibilitychange", () => { if (document.hidden) racePause(); });

/* ---------- หน้าตั้งค่า: เลือกรถ + แบบคำถาม ---------- */
function raceSyncSetup() {
  const on = gameMode === "race";
  $("raceCarRow").style.display = $("raceQRow").style.display = $("raceLifeRow").style.display = on ? "" : "none";
  document.querySelectorAll(".rcar-btn").forEach((b) => { const s = b.dataset.car === raceCar; b.classList.toggle("selected", s); b.setAttribute("aria-pressed", String(s)); });
  $("raceLifeSelect").firstElementChild.textContent = `❤️ ${RACE_CARS[raceCar].hearts} ชีวิต`;      // กระบะมี 4 ดวง
  document.querySelectorAll("#raceQRow .rq-btn, #raceLifeRow .rq-btn").forEach((b) => { const s = b.dataset.rl ? (b.dataset.rl === "on") === raceLives : b.dataset.rq === raceQType; b.classList.toggle("selected", s); b.setAttribute("aria-pressed", String(s)); });
}
$("raceCarSelect").addEventListener("click", (e) => {
  const b = e.target.closest(".rcar-btn");
  if (!b) return;
  sfx.click();
  raceCar = b.dataset.car;
  localStorage.setItem("cr_race_car", raceCar);
  raceSyncSetup(); updateStartBtn();
});
$("raceQSelect").addEventListener("click", (e) => {
  const b = e.target.closest(".rq-btn");
  if (!b) return;
  sfx.click();
  raceQType = b.dataset.rq;
  localStorage.setItem("cr_race_q", raceQType);
  raceSyncSetup(); updateStartBtn();
});
$("raceLifeSelect").addEventListener("click", (e) => {
  const b = e.target.closest(".rq-btn");
  if (!b) return;
  sfx.click();
  raceLives = b.dataset.rl === "on";
  localStorage.setItem("cr_race_life", b.dataset.rl);
  raceSyncSetup(); updateStartBtn();
});
