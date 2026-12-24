"use strict";
/* ================= Meteors ================= */
/* ธ.ค. 2026 — ภาพทั้งหมดปั้นด้วย Blender (tools/meteor_sprites/) แล้วเรนเดอร์เป็นสไปรต์ไว้ก่อน:
   อุกกาบาตมีหน้า 4 แบบ + เปลวไฟ 8 เฟรม, จรวดหน้ายิ้ม, แพนด้านักบินอวกาศ, ฐานยิงบนดาว 7 ดวง (ตามระดับ HSK)
   ข้อมูลเฟรมอยู่ใน METEOR_ART (data/meteor_sprites.js)
   - mSky (ไล่สี เนบิวลา ดาวนิ่ง ดาวเคราะห์ vignette) และ mBase (พื้นดาว + ฐาน) อบเป็นภาพขนาดจอ
     ใหม่เฉพาะตอน resize/เริ่มเกม/รูปโหลดเสร็จ → ต่อเฟรมมีแต่ drawImage
   ห้ามกลับไปใช้ shadowBlur / filter / สร้าง gradient ใหม่ / bloom() ในลูปต่อเฟรม
   และห้ามเพิ่มการวาดเต็มจอเกิน 2 ชั้นต่อเฟรม (GPU มือถือติด fill-rate) */
const MA = typeof METEOR_ART === "undefined" ? null : METEOR_ART;

/* ---- ดาวตามระดับ HSK (1 → 7-9) ---- */
const M_WORLDS = ["moon", "ice", "mushroom", "candy", "desert", "volcano", "palace"];
function meteorWorld() {
  const n = parseInt(currentLevel, 10);
  const i = Number.isFinite(n) ? n - 1 : [...String(currentLevel)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return M_WORLDS[((i % M_WORLDS.length) + M_WORLDS.length) % M_WORLDS.length];
}

/* ---- ชนิดอุกกาบาต (หน้าตาเท่านั้น — คะแนน/ความเร็วเหมือนกันทุกชนิด) ---- */
const M_TYPES = [
  { id: "rock", w: 0.45, halo: "255,140,50", spark: "#ffaa33", tag: "#ffb35c" },
  { id: "ice", w: 0.2, halo: "110,200,255", spark: "#9fe6ff", tag: "#8fdcff" },
  { id: "magma", w: 0.17, halo: "255,80,30", spark: "#ff7a2a", tag: "#ff8a4a" },
  { id: "crystal", w: 0.18, halo: "200,90,255", spark: "#d98aff", tag: "#dc9bff" },
];
function pickMeteorType() {
  let r = Math.random();
  for (const t of M_TYPES) if ((r -= t.w) < 0) return t;
  return M_TYPES[0];
}

/* ---- ขนาดตามจอ: mU = ฐาน/จรวด/แพนด้า (px ต่อ 1/100 เมตรของโมเดล), mR = อุกกาบาต ---- */
let mU = 1, mR = 1;
function meteorFitScale() {
  const gy = groundY();
  mU = Math.max(0.55, Math.min(0.75 + W / 1000, gy / 330, 1.65));
  mR = Math.max(gy < 260 ? 0.8 : 1, Math.min(W / 560, gy / 480, 1.35));
}
const mGroundLine = () => groundY() - 20 * mU;   // เส้นที่ฐานยิงกับแพนด้ายืน (z = 0 ของโมเดล)

function meteorLoadArt() {
  if (!MA) return;
  for (const s of [MA.meteors.src, MA.flames.src, MA.kit.src, MA.panda.src]) crImg(s);
  M_BOOM.forEach((s) => crImg(s));
}
function meteorLoadWorld() {
  if (!MA) return;
  const w = MA.worlds[meteorWorld()];
  for (const s of [w.ground[0], w.planet[0]]) crImg(s, () => { meteorStaticsDirty = true; });
}

// ของที่หน้าโหลด (crLoadGame) ต้องเช็กให้ครบก่อนเริ่ม: อุกกาบาต 4 แบบ จรวด แพนด้า ยานที่ลอยผ่าน ดาวของระดับนี้ ระเบิด เสียง
function meteorLoadItems() {
  const items = [{ name: "เสียงจรวดและเสียงระเบิด", fx: ["jet", "boom"] }];
  if (!MA) return items;
  const kinds = Object.values(MA.kinds), kit = MA.kit, w = MA.worlds[meteorWorld()];
  const rocks = [MA.meteors.src, ...crSheetSize(kinds.flatMap((k) => k.f))];
  const flames = [MA.flames.src, ...crSheetSize(kinds.flatMap((k) => k.flame))];
  const kitSrc = [kit.src, ...crSheetSize(Object.values(kit.items))];
  const names = { rock: "อุกกาบาตหิน", ice: "อุกกาบาตน้ำแข็ง", magma: "อุกกาบาตลาวา", crystal: "อุกกาบาตคริสตัล" };
  const put = (c, src, f, x, y, k) => c.drawImage(crImgs[src].img, f[0], f[1], f[2], f[3], x + f[4] * k, y + f[5] * k, f[2] * k, f[3] * k);
  const [ground, planet] = [w.ground, w.planet];
  return [
    ...Object.entries(MA.kinds).map(([id, k]) => ({
      name: names[id], srcs: [rocks, flames],
      draw(c, n) {
        const r = n * 0.25;
        put(c, flames[0], k.flame[0], n / 2, n * 0.66, r * 1.04 / MA.flames.ppr);
        put(c, rocks[0], k.f[0], n / 2, n * 0.68, r / MA.meteors.ppr);
      },
    })),
    ...[["rocket", "จรวด"], ["ufo", "จานบิน"], ["satellite", "ดาวเทียม"]].map(([id, name]) =>
      ({ name, srcs: [kitSrc], draw: (c, n) => crLoadPic(c, n, kit.src, kit.items[id]) })),
    { name: "แพนด้านักบินอวกาศ", srcs: [[MA.panda.src, ...crSheetSize(MA.panda.f)]], draw: (c, n) => crLoadPic(c, n, MA.panda.src, MA.panda.f[0]) },
    { name: "ดาวเคราะห์บนท้องฟ้า", srcs: [planet.slice(0, 3)], draw: (c, n) => crLoadPic(c, n, planet[0]) },
    { name: "พื้นดาวและฐานยิง", srcs: [ground.slice(0, 3)], draw: (c, n) => crLoadPic(c, n, ground[0], [(ground[1] - ground[2]) / 2, 0, ground[2], ground[2]], true) },
    { name: "ไฟและควันระเบิด", srcs: M_BOOM.map((s) => [s, 1, 1]), draw: (c, n) => { crLoadPic(c, n, M_BOOM[2]); crLoadPic(c, n, M_BOOM[0]); } },
    ...items,
  ];
}

// อุกกาบาตตกทีละก้อน: ก้อนใหม่เกิดได้เมื่อก้อนบนสุดตกลงมาไกลพอ (ไม่เกิดซ้อน/ติดกัน)
const meteorGap = () => Math.max(150, groundY() * (gw ? 0.2 : 0.3));
function meteorSpawnClear() {
  if (meteors.length >= (gw ? GW_ON_SCREEN : maxOnScreen())) return false;
  let top = Infinity;
  for (const m of meteors) top = Math.min(top, m.y - m.r);
  return top >= meteorGap();
}

function spawnMeteor() {
  if (!meteorSpawnClear()) return false;
  const next = gw && gwTake();
  if (gw && !next) return false;                   // โหมดเขียน: ข้อมูลเส้นขีดยังไม่มา
  const w = next ? next.word : pick(pool);
  ctx.font = `700 16px sans-serif`;
  const tw = Math.max(ctx.measureText(w[1]).width, 28);
  const r = Math.max(26, tw / 2 + 12);
  const vr = Math.max(34, r) * mR;                 // รัศมีที่วาด (r ใช้คิดระยะ/การชนเหมือนเดิม)
  const type = pickMeteorType();
  const label = makeMeteorLabelSprite(w[1], Math.min(26, Math.max(15, r * 0.52)) * mR, Math.min(W * 0.86, vr * 2.5), type.tag);
  // ก้อนใหม่ห้ามเร็วกว่าก้อนก่อนหน้า ไม่อย่างนั้นจะไล่ทันจนระยะห่างหายไป
  let speed = fallSpeed() * rand(0.9, 1.1);
  for (const o of meteors) speed = Math.min(speed, o.speed);
  // เลี่ยงตำแหน่งแนวนอนเดียวกับก้อนล่าสุด
  const last = meteors[meteors.length - 1];
  const edge = Math.min(W / 2, Math.max(vr, label.w / 2) + 6);
  let x = rand(edge, W - edge);
  for (let k = 0; k < 6 && last && Math.abs(x - last.x) < Math.min(W * 0.25, 140); k++) x = rand(edge, W - edge);
  const m = {
    word: w, type, x, y: -r - 20, r, vr, speed, label,
    seed: Math.floor(Math.random() * 1e9),
    face: Math.random() < 0.6 ? 0 : 1,             // 0 = หน้าบึ้ง, 1 = หน้าแลบลิ้น (2 = ตกใจ ตอนโดนเล็ง)
    flip: Math.random() < 0.5,
    wobble: rand(0, 6.28),
    ember: rand(0, 0.08),
  };
  if (next) gwJoin(m, next, destroyed);
  meteors.push(m);
  return true;
}

// ป้ายพินอินบนท้องอุกกาบาต (ข้อความ/ขนาดคงที่ต่อลูก → อบครั้งเดียว): พื้นเข้ม ขอบสีตามชนิด อ่านออกทุกพื้นหลัง
function makeMeteorLabelSprite(text, fontPx, maxW, color) {
  const dpr = DPR, fam = '"Noto Sans", "Noto Sans Thai", sans-serif';
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = `700 ${fontPx}px ${fam}`;
  let tw = probe.measureText(text).width;
  const room = maxW - fontPx;
  if (tw > room) { fontPx *= room / tw; tw = room; }
  const bw = tw + fontPx, bh = fontPx * 1.52, pad = 4;
  const w = Math.ceil(bw + pad * 2), h = Math.ceil(bh + pad * 2);
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * dpr);
  cv.height = Math.ceil(h * dpr);
  const c2 = cv.getContext("2d");
  c2.scale(dpr, dpr);
  c2.beginPath();
  c2.roundRect ? c2.roundRect(pad, pad, bw, bh, bh / 2) : c2.rect(pad, pad, bw, bh);
  c2.fillStyle = "rgba(14,10,38,.88)"; c2.fill();
  c2.lineWidth = Math.max(1.6, fontPx * 0.11); c2.strokeStyle = color; c2.stroke();
  c2.font = `700 ${fontPx}px ${fam}`;
  c2.textAlign = "center"; c2.textBaseline = "middle";
  c2.fillStyle = "#ffffff";
  c2.fillText(text, w / 2, h / 2 + fontPx * 0.05);
  return { cv, w, h };
}

function meteorFall(m, dt) {
  m.y += m.speed * dt;
  m.x += Math.sin((m.wobble += dt * 2)) * 12 * dt;
  // สะเก็ดไฟหลุดจากหาง (ตกช้ากว่าลูก → ลอยค้างเป็นทางด้านหลัง)
  if ((m.ember -= dt) <= 0) {
    m.ember = rand(0.045, 0.09);
    mAddParticle(m.x + rand(-0.6, 0.6) * m.vr, m.y - m.vr * rand(0.6, 2.2), rand(-14, 14), m.speed * rand(0.1, 0.35),
                 rand(0.35, 0.7), m.type.spark, rand(1, 2.3), 0);
  }
}

function hitGround(m, idx) {
  meteors.splice(idx, 1);
  meteorCrash(m);
  if (mEndT > 0) return;                           // จบเกมแล้ว: ลูกที่ค้างบนฟ้าตกให้เห็นเฉย ๆ
  combo = 0;
  lives--;
  music.setIntensity(1 - lives / 3); // เลือดน้อยลง = ดนตรีเข้มข้นขึ้น
  sfx.damage();
  mPandaDo(lives <= 0 ? "lose" : "hurt");
  updateHUD();
  ensurePlayable();
  if (lives <= 0) mEndT = M_END;                   // ให้เห็นแรงระเบิดกับแพนด้าก่อนขึ้นหน้าจบเกม
}

/* ================= Options (rocket buttons) ================= */
function refreshOptions() {
  // candidates: words of meteors currently on screen (prefer lowest)
  const onScreen = [...meteors].sort((a, b) => b.y - a.y)
    .map((m) => m.word);
  const chosen = [], usedPinyin = new Set();
  for (const w of onScreen) {
    if (chosen.length >= 4) break;
    if (!usedPinyin.has(w[1])) { chosen.push(w); usedPinyin.add(w[1]); }
  }
  // distractors that do NOT match any active meteor
  const activePinyin = new Set(meteors.map((m) => m.word[1]));
  while (chosen.length < 4) {
    const w = pick(pool);
    if (!activePinyin.has(w[1]) && !usedPinyin.has(w[1])) {
      chosen.push(w); usedPinyin.add(w[1]);
    }
  }
  options = shuffle(chosen);
}

function ensurePlayable() {
  if (gw) return;                                  // โหมดเขียนไม่มีปุ่ม
  // if no button matches any meteor anymore, regenerate
  const activePinyin = new Set(meteors.map((m) => m.word[1]));
  if (!options.some((w) => activePinyin.has(w[1]))) {
    refreshOptions();
    renderOptions();
  }
}

function renderOptions() {
  optBtns.forEach((btn, i) => {
    const w = options[i];
    btn.textContent = w ? w[0] : "";
    btn.classList.remove("flash-wrong", "flash-right");
  });
}

function fireOption(i) {
  if (!running || paused || mEndT > 0) return;
  const now = performance.now();
  if (now < stunUntil) return;
  const w = options[i];
  if (!w) return;

  // find lowest meteor with matching pinyin
  let target = -1, ty = -Infinity;
  meteors.forEach((m, idx) => {
    if (m.word[1] === w[1] && m.y > ty) { ty = m.y; target = idx; }
  });

  if (target >= 0) {
    meteorShoot(meteors[target], w);
    optBtns[i].classList.add("flash-right");
    setTimeout(() => optBtns[i].classList.remove("flash-right"), 250);
    refreshOptions();
    renderOptions();
  } else {
    combo = 0;
    score = Math.max(0, score - 5);
    stunUntil = now + 450;
    sfx.wrong();
    optBtns[i].classList.add("flash-wrong");
    setTimeout(() => optBtns[i].classList.remove("flash-wrong"), 400);
    const wf = $("wrongFlash");
    wf.classList.remove("hide"); wf.classList.add("show");
    setTimeout(() => { wf.classList.remove("show"); wf.classList.add("hide"); }, 80);
    updateHUD();
  }
}

// ตอบถูก (w = คำที่ผู้เล่นเลือกหรือเขียน): ปล่อยจรวดไปหาลูก m
function meteorShoot(m, w) {
  meteors.splice(meteors.indexOf(m), 1);
  combo++;
  const heightBonus = Math.round(Math.max(0, (groundY() - m.y) / groundY()) * 10);
  const pts = 10 + heightBonus + Math.min(combo - 1, 5) * 2;
  score += pts;
  stopSpeech();                                   // ตัดคำก่อนหน้า คำใหม่จะอ่านหลังระเบิด (mSayWord)
  clearTimeout(mSayT);
  sfx.rocket();
  // จุดควบคุมสุ่ม → เส้นทางโค้ง Bézier (ไม่ใช่แนวตรง) แต่ยังพุ่งเข้าเป้าหมายเดิม
  const x1 = baseX(), y1 = mGroundLine() - 60 * mU;
  const dx = m.x - x1, dy = m.y - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const off = Math.min(rand(0.25, 0.55) * dist, 200) * (Math.random() < 0.5 ? -1 : 1);
  missiles.push({
    x1, y1, x2: m.x, y2: m.y,
    cx: (x1 + m.x) / 2 + (-dy / dist) * off,
    cy: (y1 + m.y) / 2 + (dx / dist) * off - rand(10, 60),
    t: 0, trail: [], type: m.type, m, word: w,
  });
  mRise = 0;                                      // ฐานว่าง → ลำใหม่ค่อย ๆ โผล่
  mPandaDo("fire");
  mFireball(baseX(), mGroundLine() - 6 * mU, 15 * mU, 4);
  floaters.push({ x: m.x, y: m.y - m.vr, text: "+" + pts, age: 0, life: 0.9, color: "#ffd76a" });
  showToast(`<span class="toast-zh">${w[0]}</span> <span class="toast-py">${w[1]}</span> <span class="toast-eq">=</span> <span class="toast-th">${w[2]}</span>`);
  destroyed++;
  metDone.add(m.word[0]);
  updateHUD();
}
// โหมดเขียนคำ (js/23-gamewrite.js): รายการเรียงตามลำดับเกิด = ลำดับที่จะถึงพื้น
const mWriteApi = {
  bar: rocketBar,
  list: () => meteors.slice(),
  dist: (m) => groundY() - m.y - m.r * 0.4,
  enter: (m) => (m.y < m.vr * 1.3 ? 130 * mR : 0),
  fire: (m) => meteorShoot(m, m.word),
};

optBtns.forEach((btn, i) => {
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); fireOption(i); });
});

// คำจีนของอุกกาบาตอยู่ใน canvas: แตะบริเวณป้ายคำเพื่อเปิดบับเบิ้ลคำแปล/ดูเส้นขีด
canvas.addEventListener("click", (e) => {
  if (!running || paused || !meteors.length) return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / Math.max(1, r.width);
  const y = (e.clientY - r.top) * H / Math.max(1, r.height);
  const target = [...meteors].reverse().find((m) => Math.hypot(x - m.x, y - m.y) <= Math.max(28, m.vr * 1.5));
  if (target) crOpenCanvasTextBubble(target.word[0], e.clientX, e.clientY);
});


/* ================= Effects ================= */
// อนุภาค: จำกัดจำนวน + ใช้ object ซ้ำ (free list) ไม่สร้างใหม่ทุกครั้ง → GC ไม่สะดุดกลางเกม
const M_MAX_PARTICLES = 200;
const M_BOOM = ["sprites/bomb/fire-a.webp", "sprites/bomb/fire-b.webp", "sprites/bomb/smoke.webp"];   // ไฟ-ควันสมจริงชุดเดียวกับเกมปลดระเบิด
const M_END = 1.8, M_RISE = 0.3;                   // วินาทีก่อนขึ้นหน้าจบเกม / จรวดลำใหม่โผล่จากฐาน
const M_PANDA_T = { fire: 0.6, hurt: 0.8, lose: 1.9 };
const mPartFree = [];
let mDebris = [], mFlashes = [], mPuffs = [], mRise = 1, mEndT = 0, mClock = 0;
let mPanda = { a: "idle", t: 0 }, mDecor = null, mDecorWait = 6;
function mAddParticle(x, y, vx, vy, life, color, r, g = 200) {
  if (particles.length >= M_MAX_PARTICLES) return;
  const p = mPartFree.pop() || {};
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.age = 0;
  p.r = r; p.g = g; p.spr = mSparkSprite(color);
  particles.push(p);
}
function mAddFlash(x, y, size, life = 0.22) {
  mFlashes.push({ x, y, size, age: 0, life });
}
function mPandaDo(a) {
  if (mPanda.a === "lose") return;
  mPanda = { a, t: 0 };
}
function meteorResetFx() {
  mDebris = []; mFlashes = []; mPuffs = []; mRise = 1; mEndT = 0;
  mPanda = { a: "idle", t: 0 }; mDecor = null; mDecorWait = rand(4, 9);
}

function explosion(x, y, color, n) {
  rings.push({ x, y, r: 10, max: rand(70, 100) * mR, age: 0, life: 0.4, color });
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), sp = rand(40, 260) * mR;
    mAddParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.4, 0.9), color, rand(1.5, 4));
  }
}
// เศษอุกกาบาตแตกกระจาย (ชิ้นภาพจาก Blender หมุนตกตามแรงโน้มถ่วง)
function meteorDebris(x, y, type, n, size, up = false) {
  for (let i = 0; i < n; i++) {
    const a = up ? rand(-2.8, -0.35) : rand(0, 6.28), sp = rand(110, 300) * mR;
    mDebris.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      rot: rand(0, 6.28), vr: rand(-9, 9), size: size * rand(0.16, 0.34),
      kit: `chunk_${type.id}_${i % 3}`, age: 0, life: rand(0.8, 1.2),
    });
  }
}
// ลูกไฟ + ควันจริง: ไฟมาก่อน ควันตามหลังแล้วลอยขึ้น
function mFireball(x, y, size, smoke = 4) {
  for (let i = 0; i < smoke; i++) {
    mPuffs.push({ img: M_BOOM[2], x: x + rand(-0.4, 0.4) * size, y: y + rand(-0.3, 0.3) * size, vx: rand(-26, 26), vy: rand(-50, -16),
                  life: rand(0.7, 1.15), age: -0.10 - i * 0.03, r: size * rand(0.75, 1.15), rot: rand(0, 6), a: 0.62 });
  }
  for (let i = 0; i < 3; i++) {
    mPuffs.push({ img: M_BOOM[i % 2], x: x + rand(-0.2, 0.2) * size, y: y + rand(-0.2, 0.2) * size, vx: rand(-16, 16), vy: rand(-28, 0),
                  life: rand(0.32, 0.52), age: -i * 0.03, r: size * rand(1.0, 1.4), rot: rand(0, 6), a: 1 });
  }
}
// จรวดชนอุกกาบาต: แสงวาบ + วงคลื่น + ไฟ + สะเก็ดสีตามชนิด + เศษหิน
// อ่านคำหลังระเบิดเล็กน้อย: เล่นพร้อมกันแล้วเสียงไอพ่น/ระเบิดบังคำจีน (วัดแล้ว: คำเริ่ม ~0.5 วิหลังยิง ตอนนั้นเอฟเฟกต์เบาลงมากแล้ว)
let mSayT = 0;
function mSayWord(w) {
  clearTimeout(mSayT);
  mSayT = setTimeout(() => { if (running && !paused) speakWordHit(w); }, 130);
}
function meteorBurst(x, y, type, vr = 46) {
  explosion(x, y, type.spark, 26);
  mAddFlash(x, y, vr * 4.2, 0.26);
  mFireball(x, y, vr * 1.3);
  meteorDebris(x, y, type, 7, vr);
}
// อุกกาบาตกระแทกพื้น: แรงกว่า + ฝุ่นควันกองใหญ่ + จอสั่น
function meteorCrash(m) {
  const y = groundY() - 12 * mU;
  shakeT = 0.45;
  sfx.meteorBoom(0.3);
  explosion(m.x, y, "#ff7a3a", 26);
  mAddFlash(m.x, y, m.vr * 4.5, 0.24);
  mFireball(m.x, y - m.vr * 0.3, m.vr * 1.25, 6);
  meteorDebris(m.x, y, m.type, 7, m.vr, true);
}

// พลุบนหน้าจอที่เลื่อนได้ (เช่น เกมเขียนเป็นประโยค): ชั้น fixed เต็มจอ พลุจึงอยู่กลางจอที่มองเห็นเสมอ
// ไม่ว่าเลื่อนหน้าไปถึงไหน — ชั้นนี้ไม่รับการแตะ และลบตัวเองหลังพลุจบ
function confettiScreen(screen, n = 28) {
  if (!screen) return;
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  screen.appendChild(layer);
  confettiBurst(layer, n);
  setTimeout(() => layer.remove(), 1600);
}

function confettiBurst(container, n = 28) {
  const colors = ["#ffd23c", "#58ff88", "#6a7af0", "#ff6a9d", "#8fd3ff"];
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    p.className = "confetti";
    const dx = rand(-190, 190);
    p.style.setProperty("--mx", dx * 0.55 + "px");
    p.style.setProperty("--my", rand(-240, -110) + "px");
    p.style.setProperty("--dx", dx + "px");
    p.style.setProperty("--fy", rand(140, 300) + "px");
    p.style.setProperty("--rot", rand(-700, 700) + "deg");
    p.style.setProperty("--dur", rand(0.75, 1.25) + "s");
    p.style.background = pick(colors);
    container.appendChild(p);
    setTimeout(() => p.remove(), 1500);
  }
}

function showToast(html, id = "toast", duration = 1800) {
  const t = $(id);
  t.innerHTML = html;
  t.classList.add("show");
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove("show"), duration);
}

function updateHUD() {
  $("score").textContent = score;
  crLives($("lives"), lives);
  $("metProg").textContent = progPct(metDone.size, pool.length);
}

/* ================= ภาพที่อบไว้ (สร้างใหม่เมื่อ meteorStaticsDirty) ================= */
let mSky = null, mBase = null;
const mSparkCache = new Map();
const mSpr = {
  glowW: softSprite("255,255,255", 64), glowWarm: softSprite("255,180,90", 64), glowRed: softSprite("255,45,35", 64),
  smoke: softSprite("200,208,230", 64), shadow: softSprite("6,4,24", 64), star: mStarSprite(),
};
for (const t of M_TYPES) t.haloSpr = softSprite(t.halo, 64);

function meteorBuildStatics() {
  meteorStaticsDirty = false;
  meteorFitScale();
  meteorLoadWorld();
  mSky = mBuildSky(groundY());
  mBase = mBuildBase(groundY());
  $("toast").style.bottom = Math.round(H - mGroundLine() + 112 * mU) + "px";   // คำแปลลอยเหนือจรวด ไม่บังแพนด้า
}

// สะเก็ดไฟ: แกนขาว → สี → โปร่ง (แคชตามสี; สีที่ใช้มีไม่กี่สี)
// color ต้องเป็น hex 6 หลัก (#rrggbb) เพราะต่อท้ายค่า alpha เป็น #rrggbbaa
function mSparkSprite(color) {
  let cv = mSparkCache.get(color);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = cv.height = 32;
  const c = cv.getContext("2d");
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,.95)");
  g.addColorStop(0.22, color);
  g.addColorStop(0.5, color + "55");
  g.addColorStop(1, color + "00");
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  mSparkCache.set(color, cv);
  return cv;
}

function mStarSprite() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 32;
  const c = cv.getContext("2d");
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.16, "rgba(235,242,255,.9)");
  g.addColorStop(0.42, "rgba(160,190,255,.16)");
  g.addColorStop(1, "rgba(160,190,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  c.fillStyle = "rgba(220,235,255,.35)";   // ประกายแฉกบาง ๆ
  c.fillRect(15.5, 3, 1, 26); c.fillRect(3, 15.5, 26, 1);
  return cv;
}

/* ---- ท้องฟ้า (W × groundY): ไล่สี + เนบิวลา + ทางช้างเผือก + ดาวนิ่ง + ดาวเคราะห์ของระดับนั้น ---- */
function mBuildSky(gy) {
  const L = makeLayer(W, gy, DPR), c = L.c, r = seededRng(4242), big = Math.max(W, gy);
  const w = MA ? MA.worlds[meteorWorld()] : { sky: ["#050722", "#141a4e", "#3b3f86"], neb: ["70,90,235", "120,80,220", "60,150,240"] };
  const sky = c.createLinearGradient(0, 0, 0, gy);
  sky.addColorStop(0, w.sky[0]); sky.addColorStop(0.55, w.sky[1]); sky.addColorStop(1, w.sky[2]);
  c.fillStyle = sky; c.fillRect(0, 0, W, gy);
  // เนบิวลา: ก้อนแสงนุ่มหลายสีซ้อนแบบบวก
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) {
    const rad = big * (0.2 + r() * 0.3), x = r() * W, y = r() * gy * 0.7;
    c.globalAlpha = 0.10 + r() * 0.13;
    c.drawImage(softSprite(w.neb[i % 3], 128), x - rad, y - rad * 0.7, rad * 2, rad * 1.4);
  }
  const cx = W * 0.45, cy = gy * 0.38, ang = -0.55, len = big * 1.3;
  c.save();
  c.translate(cx, cy); c.rotate(ang); c.scale(1, 0.16);
  c.globalAlpha = 0.25;
  c.drawImage(softSprite(w.neb[1], 128), -len / 2, -len / 2, len, len);
  c.restore();
  c.globalCompositeOperation = "source-over";
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let i = 0; i < 420; i++) {
    const u = (r() - 0.5) * len, v = (r() + r() + r() - 1.5) * big * 0.07;
    const x = cx + u * ca - v * sa, y = cy + u * sa + v * ca;
    if (y < 0 || y > gy) continue;
    c.globalAlpha = (0.15 + r() * 0.45) * (1 - y / gy * 0.7);
    c.fillStyle = r() < 0.25 ? "#ffe4d0" : "#e6ecff";
    c.fillRect(x, y, 0.6 + r() * 0.9, 0.6 + r() * 0.9);
  }
  for (let i = 0; i < 260; i++) {
    const y = r() * gy, s = 0.5 + r() * 1.2;
    c.globalAlpha = (0.25 + r() * 0.65) * (1 - y / gy * 0.8);
    c.fillStyle = r() < 0.18 ? "#ffd9c8" : r() < 0.3 ? "#c8dcff" : "#f2f4ff";
    c.fillRect(r() * W, y, s, s);
  }
  c.globalAlpha = 1;
  // ดาวเคราะห์ดวงใหญ่ + แสงบรรยากาศรอบดาว
  const R = Math.max(36, Math.min(125, W * 0.17, gy * 0.15)), px = W * 0.77, py = Math.max(R * 1.3, gy * 0.27);
  c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.4;
  c.drawImage(softSprite(w.neb[0], 128), px - R * 2, py - R * 2, R * 4, R * 4);
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
  const p = w.planet, im = p && crImgs[p[0]];
  if (im && im.ok) {
    const k = R / p[5];
    c.drawImage(im.img, px + p[3] * R, py + p[4] * R, p[1] * k, p[2] * k);
  }
  return L;
}

/* ---- พื้นดาว + ฐานปล่อยจรวด: ภาพกว้าง 14 เมตร จุดกลาง = ฐานยิง ตัดตามความกว้างจอ ---- */
function mBuildBase(gy) {
  const w = MA && MA.worlds[meteorWorld()], gl = mGroundLine();
  const g = w && w.ground, s = Math.max(mU, W / 1380);
  const top = Math.max(0, Math.floor(g ? gl - g[4] * s : gl)), L = makeLayer(W, H - top, DPR), c = L.c;
  L.top = top; L.s = s;
  c.translate(0, -top);
  c.fillStyle = w ? w.base : "#2a2a4a";
  const im = g && crImgs[g[0]];
  if (im && im.ok) {
    const k = s / g[3], y = gl - g[4] * s;
    c.drawImage(im.img, W / 2 - g[1] * k / 2, y, g[1] * k, g[2] * k);
    c.fillRect(0, Math.floor(y + g[2] * k) - 1, W, H);
  } else c.fillRect(0, gl - 6, W, H);
  return L;
}
// ไฟเตือนกะพริบบนหอปล่อย/บ้านพัก (หน่วยโมเดลจากฐานยิง)
const M_LIGHTS = [[70, -180, 2.4, 0], [193, -89, 3, 1.4], [-438, -89, 3, 4]];

/* ================= Draw (ต่อเฟรม: drawImage เป็นหลัก) ================= */
// ชิ้นภาพจาก kit.webp: จุดอ้างอิงของโมเดลอยู่ที่ (x, y), s = px ต่อ 1/100 เมตร
function mKit(name, x, y, s) {
  const sheet = MA && crImgs[MA.kit.src];
  if (!sheet || !sheet.ok) return false;
  const f = MA.kit.items[name], k = s / f[6];
  ctx.drawImage(sheet.img, f[0], f[1], f[2], f[3], x + f[4] * k, y + f[5] * k, f[2] * k, f[3] * k);
  return true;
}
function mFrame(sheet, f, x, y, k) {
  ctx.drawImage(sheet.img, f[0], f[1], f[2], f[3], x + f[4] * k, y + f[5] * k, f[2] * k, f[3] * k);
}
// เปลวไฟ 8 เฟรมวนไม่มีรอยต่อ, r = รัศมีหัวไฟ, ชี้ขึ้น (จรวดกลับหัวเอง)
function mFlame(kind, x, y, r, t) {
  const sheet = MA && crImgs[MA.flames.src];
  if (!sheet || !sheet.ok) return;
  mFrame(sheet, MA.kinds[kind].flame[Math.floor(t) % 8], x, y, r / MA.flames.ppr);
}

function drawBackground(dt) {
  ctx.drawImage(mSky.cv, 0, 0, mSky.w, mSky.h);
  // ดาวที่เลื่อน/กะพริบ (parallax 3 ชั้นตามความเร็ว)
  for (const s of stars) {
    s.tw += dt * 2;
    s.y += (s.spd * dt) / Math.max(H, 1);
    if (s.y > 0.75) { s.y = -0.02; s.x = Math.random(); }
    ctx.globalAlpha = (0.45 + 0.4 * Math.sin(s.tw)) * (1 - s.y);
    const d = s.r * 4.2;
    ctx.drawImage(mSpr.star, s.x * W - d / 2, s.y * H - d / 2, d, d);
  }
  ctx.globalAlpha = 1;
  // จานบินเอเลี่ยน/ดาวเทียม ลอยผ่านช้า ๆ ทีละลำ หลังอุกกาบาต
  if (mDecor) {
    const d = mDecor;
    d.x += d.vx * dt;
    ctx.save();
    ctx.translate(d.x, d.y + Math.sin(mClock * 1.6) * 5);
    ctx.rotate(d.kind === "ufo" ? Math.sin(mClock * 1.1) * 0.08 : mClock * 0.05);
    ctx.globalAlpha = 0.92;
    mKit(d.kind, 0, 0, mU * d.s);
    ctx.restore();
    if (d.x < -90 * mU || d.x > W + 90 * mU) { mDecor = null; mDecorWait = rand(9, 18); }
  } else if ((mDecorWait -= dt) <= 0) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    mDecor = { kind: Math.random() < 0.6 ? "ufo" : "satellite", x: dir > 0 ? -70 * mU : W + 70 * mU, y: groundY() * rand(0.2, 0.42), vx: dir * rand(18, 30), s: rand(0.55, 0.8) };
  }
}

function drawBase(dt) {
  ctx.drawImage(mBase.cv, 0, mBase.top, mBase.w, mBase.h);
  const cx = baseX(), gl = mGroundLine();
  glowOn(ctx);
  for (const [x, y, sp, ph] of M_LIGHTS) {
    ctx.globalAlpha = Math.max(0, Math.sin(mClock * sp + ph));
    const d = 20 * mBase.s;
    ctx.drawImage(mSpr.glowRed, cx + x * mBase.s - d / 2, gl + y * mBase.s - d / 2, d, d);
  }
  glowOff(ctx);

  // จรวดบนฐาน: ยิงแล้วลำใหม่โผล่ขึ้นมาจากช่อง (ตัดส่วนที่ยังอยู่ใต้ขอบช่องออก)
  mRise = Math.min(1, mRise + dt / M_RISE);
  const stun = performance.now() < stunUntil, hole = gl - 14.4 * mU;
  if (mRise > 0) {
    const q = 1 - mRise, back = 1 - q * q * (2.4 * q - 1.4);          // เด้งเลยนิดหนึ่งแล้วกลับ
    const x = cx + (stun ? Math.sin(performance.now() * 0.06) * 3 * mU : 0);
    const y = gl - 10 * mU + (1 - back) * 96 * mU + Math.sin(mClock * 2.2) * 0.8 * mU;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - 60 * mU, 0, 120 * mU, hole); ctx.ellipse(cx, hole, 25.5 * mU, 2.3 * mU, 0, 0, 6.29); ctx.clip();
    if (!mKit("rocket", x, y, mU)) { ctx.fillStyle = "#f2f4ff"; ctx.fillRect(x - 14 * mU, y - 80 * mU, 28 * mU, 80 * mU); }
    ctx.restore();
  }

  // แพนด้านักบินอวกาศที่แผงควบคุม
  const p = MA && MA.panda, sheet = p && crImgs[p.src], px = cx - 82 * mU;
  const D = M_PANDA_T[mPanda.a];
  if (dt) { mPanda.t += dt; if (D && mPanda.t >= D && mPanda.a !== "lose") mPanda = { a: "idle", t: 0 }; }
  if (sheet && sheet.ok) {
    const [from, n] = p.anims[mPanda.a];
    const i = mPanda.a === "idle" ? Math.floor(mClock / 2.2 * n) % n : Math.min(n - 1, Math.floor(mPanda.t / M_PANDA_T[mPanda.a] * n));
    ctx.globalAlpha = 0.5;
    ctx.drawImage(mSpr.shadow, px - 34 * mU, gl - 7 * mU, 86 * mU, 14 * mU);
    ctx.globalAlpha = 1;
    mFrame(sheet, p.f[from + i], px, gl, mU / p.ppu);
  }
}

// พื้นเรืองแดงใต้ลูกที่ใกล้ตก (เตือนก่อนเสียเลือด)
function drawGroundWarnings() {
  const gy = groundY(), from = gy * 0.45;
  glowOn(ctx);
  for (const m of meteors) {
    const k = (m.y - from) / Math.max(1, gy - m.r - from);
    if (k <= 0) continue;
    const kk = Math.min(1, k);
    ctx.globalAlpha = kk * (0.55 + 0.45 * Math.sin(mClock * 12 + m.seed));
    const w = m.vr * (2.6 + kk * 1.8), h = (16 + kk * 12) * mU;
    ctx.drawImage(mSpr.glowRed, m.x - w / 2, gy - 8 * mU - h / 2, w, h);
  }
  glowOff(ctx);
}

function drawMeteor(m, scared) {
  const T = m.type, r = m.vr;
  // แสงรอบลูก + เปลวไฟด้านหลัง → ตัวหินมีหน้า → ป้ายพินอิน
  glowOn(ctx);
  ctx.globalAlpha = 0.5;
  ctx.drawImage(T.haloSpr, m.x - r * 2.1, m.y - r * 2.3, r * 4.2, r * 4.2);
  glowOff(ctx);
  mFlame(T.id, m.x, m.y - r * 0.08, r * 1.04, mClock * 13 + m.seed % 8);
  const sheet = MA && crImgs[MA.meteors.src];
  ctx.save();
  ctx.translate(m.x + (scared ? Math.sin(mClock * 70) * 2.5 : 0), m.y);
  ctx.rotate(Math.sin(m.wobble * 1.3) * 0.09);
  if (sheet && sheet.ok) {
    if (m.flip) ctx.scale(-1, 1);
    mFrame(sheet, MA.kinds[T.id].f[scared ? 2 : m.face], 0, 0, r / MA.meteors.ppr);
  } else {
    ctx.fillStyle = T.tag; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill();
  }
  ctx.restore();
  ctx.drawImage(m.label.cv, m.x - m.label.w / 2, m.y + r * 0.40 - m.label.h / 2, m.label.w, m.label.h);
}

// วงเล็งรอบลูกที่กำลังเขียนคำอยู่ (โหมดเขียนคำ): อบครั้งเดียว ต่อเฟรมแค่หมุนภาพ
let mAimSprite = null;
function drawAim(m) {
  if (!mAimSprite) {
    const L = makeLayer(160, 160, 1.5), c = L.c;
    c.translate(80, 80); c.lineCap = "round";
    for (const [w, col] of [[11, "rgba(20,14,46,.75)"], [6, "#ffe14d"]]) {
      c.lineWidth = w; c.strokeStyle = col; c.fillStyle = col;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        c.beginPath(); c.arc(0, 0, 66, a - 0.42, a + 0.42); c.stroke();
        c.beginPath(); c.moveTo(Math.cos(a) * 58, Math.sin(a) * 58); c.lineTo(Math.cos(a) * 72, Math.sin(a) * 72); c.stroke();
      }
    }
    mAimSprite = L.cv;
  }
  const d = m.vr * (3 + 0.12 * Math.sin(mClock * 5));
  ctx.save();
  ctx.translate(m.x, m.y); ctx.rotate(mClock * 0.5);
  ctx.drawImage(mAimSprite, -d / 2, -d / 2, d, d);
  ctx.restore();
}

// จรวดที่ยิงออกไป = ลำเดียวกับบนฐาน: ออกจากฐานตรง ๆ แล้วโค้งเข้าหาเป้า ตัวเล็กลงเล็กน้อย
function drawMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const ms = missiles[i];
    ms.t += dt * 4.2;
    const t = Math.min(ms.t, 1);
    const e = 1 - Math.pow(1 - t, 1.6);
    const it = 1 - e;
    const x = it * it * ms.x1 + 2 * it * e * ms.cx + e * e * ms.x2;
    const y = it * it * ms.y1 + 2 * it * e * ms.cy + e * e * ms.y2;
    if (ms.m) drawMeteor(ms.m, true);              // เป้ายังอยู่จนกว่าจรวดจะถึง (ทำหน้าตกใจ)

    if (dt) ms.trail.push({ x, y, age: 0 });
    for (const p of ms.trail) p.age += dt;
    while (ms.trail.length && ms.trail[0].age >= 0.4) ms.trail.shift();   // จุดเก่าสุดอยู่หน้าเสมอ
    for (const p of ms.trail) {
      const a = (0.4 - p.age) / 0.4, rad = (5 + p.age * 42) * mU;
      ctx.globalAlpha = a * 0.5;
      ctx.drawImage(mSpr.smoke, p.x + Math.sin(p.age * 30 + x) * 2 - rad, p.y - rad, rad * 2, rad * 2);
    }
    ctx.globalAlpha = 1;
    if (ms.t >= 1) {
      meteorBurst(ms.x2, ms.y2, ms.type || M_TYPES[0], ms.m ? ms.m.vr : 46);
      shakeT = Math.max(shakeT, 0.18);
      sfx.meteorBoom();
      mSayWord(ms.word);
      missiles.splice(i, 1);
      continue;
    }

    // หันหัวจรวดตามทิศเส้นโค้ง (derivative ของ Bézier) — ช่วงแรกยังตั้งตรง
    const vx = 2 * it * (ms.cx - ms.x1) + 2 * e * (ms.x2 - ms.cx);
    const vy = 2 * it * (ms.cy - ms.y1) + 2 * e * (ms.y2 - ms.cy);
    let ang = Math.atan2(vy, vx) + Math.PI / 2;
    if (ang > Math.PI) ang -= Math.PI * 2;
    ang *= Math.min(1, t * 4);
    const s = mU * (1 - 0.38 * Math.min(1, t * 1.6));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    glowOn(ctx, 0.8);
    ctx.drawImage(mSpr.glowWarm, -34 * s, 24 * s, 68 * s, 68 * s);
    glowOff(ctx);
    ctx.save(); ctx.translate(0, 42 * s); ctx.scale(1, -1); mFlame("rock", 0, 0, 11.5 * s, mClock * 20); ctx.restore();
    if (!mKit("rocket_go", 0, 45 * s, s)) { ctx.fillStyle = "#f2f4ff"; ctx.fillRect(-12 * s, -40 * s, 24 * s, 80 * s); }
    ctx.restore();
  }
}

// ไฟ/ควันจากภาพจริง (หมุนสุ่ม โตเร็วแล้วจาง)
function drawPuffs(dt) {
  for (let i = mPuffs.length - 1; i >= 0; i--) {
    const p = mPuffs[i];
    p.age += dt;
    if (p.age < 0) continue;
    if (p.age >= p.life) mPuffs.splice(i, 1);
  }
  for (const p of mPuffs) {
    const im = crImgs[p.img];
    if (p.age < 0 || !im || !im.ok) continue;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const q = p.age / p.life, r = p.r * (0.45 + 0.75 * Math.pow(q, 0.45));
    ctx.globalAlpha = Math.min(1, (1 - q) * 1.7) * p.a;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.drawImage(im.img, -r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawRings(dt) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const g = rings[i];
    g.age += dt;
    const t = g.age / g.life;
    if (t >= 1) { rings.splice(i, 1); continue; }
    glowOn(ctx, 1 - t);
    ctx.strokeStyle = g.color;
    ctx.lineWidth = Math.max(1, 6 * (1 - t));
    // วงแหวน 2 ชั้น: วงหลัก + วงจางด้านนอก ให้ดูเป็นคลื่นแสง
    ctx.beginPath(); ctx.arc(g.x, g.y, g.r + (g.max - g.r) * t, 0, 6.28); ctx.stroke();
    ctx.globalAlpha = (1 - t) * 0.5;
    ctx.lineWidth = Math.max(1, 2 * (1 - t));
    ctx.beginPath(); ctx.arc(g.x, g.y, (g.r + (g.max - g.r) * t) * 0.72, 0, 6.28); ctx.stroke();
    glowOff(ctx);
  }
}

// แสงวาบตรงจุดระเบิด: โตเร็วแล้วจางแบบ ease-out
function drawFlashes(dt) {
  glowOn(ctx);
  for (let i = mFlashes.length - 1; i >= 0; i--) {
    const f = mFlashes[i];
    f.age += dt;
    const k = f.age / f.life;
    if (k >= 1) { mFlashes.splice(i, 1); continue; }
    const s = f.size * (0.55 + k * 0.8);
    ctx.globalAlpha = (1 - k) * (1 - k);
    ctx.drawImage(mSpr.glowW, f.x - s / 2, f.y - s / 2, s, s);
  }
  glowOff(ctx);
}

function drawDebris(dt) {
  for (let i = mDebris.length - 1; i >= 0; i--) {
    const d = mDebris[i];
    d.age += dt;
    if (d.age >= d.life) { mDebris.splice(i, 1); continue; }
    d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 320 * dt; d.rot += d.vr * dt;
    ctx.globalAlpha = Math.min(1, (1 - d.age / d.life) * 1.6);
    ctx.save();
    ctx.translate(d.x, d.y); ctx.rotate(d.rot);
    mKit(d.kit, 0, 0, d.size / 100);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(dt) {
  if (!floaters.length) return;
  ctx.font = `800 ${Math.round(22 * mR)}px 'Noto Sans Thai', sans-serif`;
  ctx.textAlign = "center";
  // ขอบเข้มด้วย strokeText แทน shadowBlur (ถูกกว่ามากบน WebView)
  ctx.lineWidth = 5; ctx.strokeStyle = "rgba(20,14,46,.85)"; ctx.lineJoin = "round";
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.age += dt;
    const t = f.age / f.life;
    if (t >= 1) { floaters.splice(i, 1); continue; }
    ctx.globalAlpha = 1 - t;
    ctx.strokeText(f.text, f.x, f.y - t * 50);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - t * 50);
  }
  ctx.globalAlpha = 1;
}

function drawParticles(dt) {
  // ประกายไฟ: sprite แสงบวก (แกนขาว+สี) — glowOn ครั้งเดียวทั้งชุด ไม่ save/restore ต่อเม็ด
  glowOn(ctx);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      // ลบแบบสลับกับตัวท้าย (O(1)) — ตัวท้ายถูกวาดไปแล้วในรอบนี้เพราะวนจากท้าย
      particles[i] = particles[particles.length - 1];
      particles.pop();
      mPartFree.push(p);
      continue;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += p.g * dt;
    ctx.globalAlpha = 1 - p.age / p.life;
    const d = p.r * 4;
    ctx.drawImage(p.spr, p.x - d / 2, p.y - d / 2, d, d);
  }
  glowOff(ctx);
}

/* ================= Loop ================= */
function loop(t) {
  if (!running) return;
  const dtMs = Math.max(0, t - lastTime);   // เฟรมแรกอาจมีเวลาก่อน performance.now() ตอนเริ่ม → ห้ามติดลบ
  const dt = Math.min(dtMs / 1000, 0.05);
  lastTime = t;
  meteorRQ.frame(dtMs, paused);           // อาจลดความละเอียด → resize() → อบภาพใหม่ด้านล่าง
  if (meteorStaticsDirty) meteorBuildStatics();

  if (!paused) {
    mClock += dt;
    if (mEndT > 0 && (mEndT -= dt) <= 0) { endGame(); return; }
    if (mEndT <= 0) spawnTimer += dt;
    const interval = gw ? GW_SPAWN : spawnInterval();
    // ครบเวลาแล้วแต่ก้อนก่อนหน้ายังอยู่ใกล้ขอบบน → รอ (ไม่รีเซ็ตเวลา) จนมีระยะห่างพอ
    if (mEndT <= 0 && spawnTimer >= interval && spawnMeteor()) {
      spawnTimer = 0;
      ensurePlayable();
    }
    if (gw) gwTick(dt, mEndT > 0);

    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      meteorFall(m, dt);
      if (m.y + m.r * 0.4 >= groundY()) hitGround(m, i);
    }
    // ลูกที่ตอบถูกแล้วตกต่อไปจนจรวดถึงตัว (ไม่ค้างรอ) จรวดจึงต้องเลี้ยวตามเป้า; ถึงพื้นก่อนก็ไม่เสียหัวใจ
    for (const ms of missiles) {
      meteorFall(ms.m, dt);
      ms.m.y = Math.min(ms.m.y, groundY() - ms.m.r * 0.4);
      ms.x2 = ms.m.x; ms.y2 = ms.m.y;
    }
  }

  drawBackground(paused ? 0 : dt);
  shakeT = Math.max(0, shakeT - dt);
  const shx = shakeT ? (Math.random() * 2 - 1) * 10 * (shakeT / 0.45) : 0;
  const shy = shakeT ? (Math.random() * 2 - 1) * 8 * (shakeT / 0.45) : 0;
  ctx.save();
  ctx.translate(shx, shy);
  drawBase(paused ? 0 : dt);
  drawGroundWarnings();
  for (const m of meteors) drawMeteor(m);
  if (gw && gw.target) drawAim(gw.target);
  drawMissiles(paused ? 0 : dt);
  drawPuffs(paused ? 0 : dt);
  drawDebris(paused ? 0 : dt);
  drawParticles(paused ? 0 : dt);
  drawFlashes(paused ? 0 : dt);
  drawRings(paused ? 0 : dt);
  drawFloaters(paused ? 0 : dt);
  ctx.restore();

  requestAnimationFrame(loop);
}
