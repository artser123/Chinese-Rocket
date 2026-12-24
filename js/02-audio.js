"use strict";
/* ================= Audio (WebAudio, no assets) ================= */
let AC = null, muted = false;
// มือถือ/แท็บเล็ต (และ APK): CPU ต่อคอร์ช้ากว่าคอมหลายเท่า แถมแย่งกับการวาดเกม → เธรดเสียงทำงานไม่ทัน
// buffer เล็ก (latencyHint "interactive" ค่าเริ่มต้น ~10 ms) แล้ว "ขาดช่วง" ออกมาเป็นเสียงแตก/ซ่าเป็นพักๆ
// ตลอดเพลง (บนคอมไม่เป็น) — จึงใช้ buffer ใหญ่ ("playback") และเพลงโหมดเบา (ดู music.revOn / tone)
const AUDIO_LITE = !!(window.CR_OFFLINE_APP || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "") ||
  (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent || ""))); // iPadOS แจ้งตัวเป็น Mac
function newAudioCtx() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (AUDIO_LITE) { try { return new C({ latencyHint: "playback" }); } catch (e) {} }
  return new C();
}
// หมายเหตุ: ปุ่มปิดเสียงสั่งปิดเฉพาะเพลงเบื้องหลัง (music.setMuted) — เสียงเอฟเฟกต์และเสียงเขียนยังเล่นปกติ
function beep(freq, dur, type = "square", vol = 0.12, slide = 0, force = false) {
  try {
    AC = AC || newAudioCtx();
    if (AC.state === "suspended") AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), AC.currentTime + dur);
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) {}
}
function noiseBurst(dur, vol, hp, lp, force = false) {
  try {
    AC = AC || newAudioCtx();
    if (AC.state === "suspended") AC.resume();
    const buf = AC.createBuffer(1, Math.ceil(AC.sampleRate * dur), AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(), g = AC.createGain();
    const f1 = AC.createBiquadFilter(), f2 = AC.createBiquadFilter();
    src.buffer = buf;
    f1.type = "highpass"; f1.frequency.value = hp;
    f2.type = "lowpass"; f2.frequency.value = lp;
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    src.connect(f1); f1.connect(f2); f2.connect(g); g.connect(AC.destination);
    src.start(); src.stop(AC.currentTime + dur);
  } catch (e) {}
}
/* ---- เสียงกระสุนโดนตัวซอมบี้ (สังเคราะห์เอง ไม่มีไฟล์) ----
   3 ชั้น: ตุ้บ = noise ย่านต่ำ + โทนตกเร็ว, เปรี้ยะ = noise กลาง-สูงที่ระดับสั่นแบบสุ่ม, แฉะ = เม็ดเสียงเล็ก ๆ โปรยหลังกระทบ
   ค่าปรับเทียบกับเสียงจริง (สมดุลย่านความถี่ + การจางหาย) — ถ้าเพิ่ม tone หรือลด noise จะกลายเป็นเสียงกลอง */
const HIT_SOUND = {
  bullet: { len: 0.34, low: 170, f0: 260, f1: 85, tone: 0.3, body: 4.0, tauLow: 0.05, mid: 1400, hi: 3200, top: 6000, midA: 1.1, hiA: 1.4, hold: 0.014, tauHi: 0.04, grains: 50, wet: 0.35 },
  heavy:  { len: 0.44, low: 135, f0: 240, f1: 62, tone: 0.5, body: 5.0, tauLow: 0.07, mid: 1200, hi: 2800, top: 5500, midA: 1.2, hiA: 1.4, hold: 0.022, tauHi: 0.055, grains: 80, wet: 0.45 },
  arrow:  { len: 0.26, low: 260, f0: 380, f1: 150, tone: 0.6, body: 3.4, tauLow: 0.032, mid: 1700, hi: 3400, top: 5000, midA: 0.9, hiA: 0.9, hold: 0.006, tauHi: 0.02, grains: 24, wet: 0.3 },
};
function makeHitSamples(P, sr) {
  const n = Math.ceil(sr * P.len), out = new Float32Array(n), R = Math.random;
  const band = (fc, q) => {   // ตัวกรอง band-pass
    let a = 0, b = 0;
    const g = 2 * Math.sin(Math.PI * fc / sr), d = 1 / q;
    return (x) => { a += g * b; b += g * (x - a - d * b); return b; };
  };
  const low = band(P.low * (0.9 + R() * 0.2), 1.1), mid = band(P.mid * (0.85 + R() * 0.3), 0.7), hi = band(P.hi * (0.85 + R() * 0.3), 0.6);
  const k = 1 - Math.exp(-2 * Math.PI * P.top / sr);
  let ph = 0, rough = 1, next = 0, r1 = 1, q1 = 0, q2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1;
    if (--next <= 0) { next = sr * (0.0006 + R() * 0.0022); rough = 0.15 + R() * R() * 1.6; }
    r1 += (rough - r1) * 0.06;
    ph += 2 * Math.PI * (P.f1 + (P.f0 - P.f1) * Math.exp(-t / 0.012)) / sr;
    q1 += k * (mid(w) * P.midA + hi(w) * P.hiA - q1); q2 += k * (q1 - q2);
    out[i] = (Math.sin(ph) * P.tone + low(w) * P.body) * Math.min(1, t / 0.002) * Math.exp(-t / P.tauLow)
      + q2 * r1 * Math.min(1, t / 0.0012) * (t < P.hold ? 1 : Math.exp(-(t - P.hold) / P.tauHi));
  }
  for (let j = 0; j < P.grains; j++) {
    const t0 = 0.006 + Math.pow(R(), 1.5) * P.len * 0.62, f = 400 * Math.pow(7, R()), tau = 0.0015 + R() * 0.005, up = (R() - 0.3) * 60;
    const a = P.wet * (0.25 + R() * R()) * Math.exp(-t0 / (P.len * 0.4)), s = Math.floor(t0 * sr), m = Math.min(n - s, Math.floor(tau * 6 * sr));
    let p = R() * 6;
    for (let i = 0; i < m; i++) {
      const u = i / sr;
      p += 2 * Math.PI * f * (1 + up * u) / sr;
      out[s + i] += a * Math.sin(p + (R() - 0.5) * 1.6) * Math.min(1, u / 0.0006) * Math.exp(-u / tau);
    }
  }
  return finishFx(out, sr, 1.8, 0.03);
}
// ไอพ่นของจรวด (เกมอุกกาบาต): ลมแรงดันสูงปั่นป่วน พุ่งขึ้นแล้วทุ้ม/เบาลงเมื่อไกลออกไป
function makeJetSamples(sr) {
  const len = 0.8, n = Math.ceil(sr * len), out = new Float32Array(n), R = Math.random;
  const f0 = 300 * (0.9 + R() * 0.2), kr = 1 - Math.exp(-2 * Math.PI * 260 / sr);
  let a1 = 0, b1 = 0, l1 = 0, l2 = 0, r1 = 0, r2 = 0, am = 1, amT = 1, next = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1, u = t / len;
    if (--next <= 0) { next = sr * (0.004 + R() * 0.012); amT = 1 + (R() - 0.5) * 0.8; }
    am += (amT - am) * (1 - Math.exp(-288 / sr));
    const g = 2 * Math.sin(Math.PI * (f0 + 620 * Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.7) * 1.1))) / sr);
    a1 += g * b1; b1 += g * (w - a1 - 0.85 * b1);
    const k = 1 - Math.exp(-2 * Math.PI * 3800 * (1 - 0.7 * u) / sr);
    l1 += k * (b1 - l1); l2 += k * (l1 - l2);
    r1 += kr * (w - r1); r2 += kr * (r1 - r2);
    const up = Math.min(1, t / 0.09);
    out[i] = (l2 + r2 * 2.2) * am * up * up * (3 - 2 * up) * (t < 0.25 ? 1 : Math.exp(-(t - 0.25) / 0.17));
  }
  return finishFx(out, sr, 1.3, 0.1);
}
// ดาวระเบิด: แรงอัดสั้น ๆ + เสียงคำรามที่ทุ้มลงเรื่อย ๆ + เศษหิน — อยู่ต่ำกว่า 1 kHz เป็นหลัก ไม่ชนกับย่านเสียงพูด
function makeBoomSamples(sr) {
  const n = Math.ceil(sr * 1.1), out = new Float32Array(n), R = Math.random;
  const top = 1500 + R() * 400, f1 = 46 + R() * 10, ks = 1 - Math.exp(-20000 / sr);
  let l1 = 0, l2 = 0, l3 = 0, c1 = 0, am = 1, amT = 1, next = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1;
    if (--next <= 0) { next = sr * (0.006 + R() * 0.018); amT = 0.45 + R() * 1.1; }
    am += (amT - am) * (1 - Math.exp(-192 / sr));
    const k = 1 - Math.exp(-2 * Math.PI * (170 + top * Math.exp(-t / 0.10)) / sr);
    l1 += k * (w - l1); l2 += k * (l1 - l2); l3 += k * (l2 - l3);
    ph += 2 * Math.PI * (f1 + 95 * Math.exp(-t / 0.045)) / sr;
    c1 += ks * (w - c1);
    out[i] = Math.min(1, t / 0.004) * (l3 * (10.5 - 5 * Math.exp(-t / 0.08)) * am * Math.exp(-t / 0.26) + Math.sin(ph) * 0.45 * Math.exp(-t / 0.13))
      + (w - c1) * 0.12 * Math.exp(-t / 0.02);
  }
  for (let j = 0; j < 34; j++) {
    const s = Math.floor((0.07 + Math.pow(R(), 1.4) * 0.55) * sr), f = 260 + R() * 900, tau = 0.004 + R() * 0.012, a = 0.3 * R() * Math.exp(-s / sr / 0.3);
    let p = R() * 6;
    for (let i = 0; i < tau * 6 * sr && s + i < n; i++) { p += 2 * Math.PI * f / sr; out[s + i] += a * Math.sin(p + (R() - 0.5) * 2) * Math.exp(-i / sr / tau); }
  }
  return finishFx(out, sr, 1.9, 0.1);
}
// ปรับยอดเป็น 1 + อิ่มเสียงเล็กน้อย + จางท้าย
function finishFx(out, sr, drive, fade) {
  const n = out.length;
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / peak * drive) / Math.tanh(drive) * Math.min(1, (n - i) / (sr * fade));
  return out;
}
/* ---- เสียงเกมแข่งรถ (สังเคราะห์เอง ไม่มีไฟล์) ----
   เครื่องยนต์ = พัลส์ไอเสียทีละสูบ (แรงไม่เท่ากันทุกสูบ) → ก้องในท่อ + ลมปั่นป่วนตามจังหวะจุดระเบิด. ทำเป็นวง (loop) 2 รอบเครื่อง ต่ำ/สูง แล้วไล่ความเร็วเล่นตามรอบจริง
   vol = ปรับให้ทุกคันดังเท่ากัน, cyl = จำนวนสูบ, lo/hi = รอบ/นาทีของวง, amp = แรงของแต่ละสูบ, off = สูบที่จุดเหลื่อม, pipe = ความยาวท่อ (วินาที), res = ย่านก้อง [Hz, ความคม, แรง], air = ลม */
const ENGINE_SOUND = {
  sedan: { vol: 1.0, cyl: 4, lo: 2800, hi: 6000, idle: 950, red: 7200, amp: [1, 0.86, 0.94, 0.8], off: [0, 0.03, 0, -0.03], pipe: 0.0052, fb: 0.52, res: [[240, 1.6, 0.8], [640, 1.6, 1.3], [1500, 1.4, 0.9]], air: 0.2, top: 2400, jit: 0.08, vary: 0.8, drive: 1.6 },
  pickup: { vol: 1.0, cyl: 8, lo: 1700, hi: 3900, idle: 650, red: 5000, amp: [1, 0.55, 0.9, 0.7, 1.1, 0.5, 0.8, 0.95], off: [0, 0.10, -0.06, 0.08, 0, 0.10, -0.08, 0.04], pipe: 0.0078, fb: 0.6, res: [[180, 1.6, 1.0], [470, 1.6, 1.3], [1150, 1.3, 0.9]], air: 0.2, top: 2400, jit: 0.08, vary: 0.8, drive: 1.9 },
  moto: { vol: 1.12, cyl: 4, lo: 4600, hi: 9400, idle: 1500, red: 11500, amp: [1, 0.9, 0.96, 0.84], off: [0, 0.02, 0, -0.02], pipe: 0.0034, fb: 0.5, res: [[380, 1.6, 0.8], [980, 1.6, 1.3], [2300, 1.4, 0.8]], air: 0.2, top: 2400, jit: 0.08, vary: 0.8, drive: 1.7 },
};
function fxBand(fc, q, sr) {   // ตัวกรอง band-pass
  let a = 0, b = 0;
  const g = 2 * Math.sin(Math.PI * Math.min(fc, sr / 6.5) / sr), d = 1 / q;
  return (x) => { a += g * b; b += g * (x - a - d * b); return b * d; };
}
function makeEngineSamples(P, rpm, sr) {
  const cyc = 120 / rpm, loops = Math.round(1.25 / cyc), n = Math.round(loops * cyc * sr), R = Math.random;
  const src = new Float32Array(n), env = new Float32Array(n), tau = Math.min(0.0011, cyc / P.cyl * 0.16) * sr, slot = n / loops / P.cyl;
  for (let c = 0; c < loops; c++) for (let k = 0; k < P.cyl; k++) {
    const at = (c * P.cyl + k + P.off[k] + (R() - 0.5) * P.jit) * slot, a = P.amp[k] * (1 + (R() - 0.5) * P.vary);
    for (let i = 0; i < tau * 14; i++) {
      const u = i / tau, j = ((Math.round(at) + i) % n + n) % n;
      src[j] += a * (u * Math.exp(1 - u) - 0.42 * Math.max(0, u - 2.2) * Math.exp(1 - (u - 2.2) / 1.9));      // อัดออก แล้วดูดกลับ
      env[j] += a * Math.exp(-u / 4);
    }
  }
  const noise = Float32Array.from({ length: n }, () => R() * 2 - 1), out = new Float32Array(n);
  const res = P.res.map(([f, q, g]) => [fxBand(f, q, sr), g]), hiss = fxBand(Math.min(3200, P.res[2][0] * 1.7), 0.7, sr), pipe = new Float32Array(Math.round(P.pipe * sr)), hp = 1 - Math.exp(-2 * Math.PI * 95 / sr);
  const kt = 1 - Math.exp(-2 * Math.PI * P.top / sr);
  let lp = 0, low = 0, low2 = 0, t1 = 0, t2 = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {       // รอบแรกอุ่นตัวกรอง รอบสองเก็บ → ต่อวงได้สนิท
    const p = pipe[i % pipe.length];
    lp += 0.45 * (p - lp);
    const x = src[i] + noise[i] * env[i] * 0.16 - lp * P.fb;
    pipe[i % pipe.length] = x;
    let y = x * 0.35 + hiss(noise[i] * (0.12 + env[i])) * P.air;
    for (const [f, g] of res) y += f(x) * g;
    low += hp * (y - low); low2 += hp * (y - low - low2);
    t1 += kt * (y - low - low2 - t1); t2 += kt * (t1 - t2);
    if (pass) out[i] = t2;                                     // ตัดต่ำกว่า ~95 Hz: ลำโพงมือถือเล่นไม่ได้ มีแต่จะสั่นแตก
  }
  return fxLoopLevel(out, P.drive);
}
// ปรับความดังเฉลี่ยของเสียงวงให้เท่ากันทุกคัน + อิ่มเสียง
function fxLoopLevel(out, drive) {
  let s = 0;
  for (const x of out) s += x * x;
  const k = 0.32 * drive / Math.sqrt(s / out.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * k) / drive;
  return out;
}
// ไอพ่นเทอร์โบ (วง): ลมแรงดันสูงทุ้ม ๆ เล่นค้างไว้เท่าที่ไนโตรทำงาน
function makeTurboLoop(sr) {
  const n = Math.round(sr * 1.5), m = Math.round(sr * 0.25), raw = new Float32Array(n + m), R = Math.random, k = 1 - Math.exp(-2 * Math.PI * 1700 / sr);
  const a = fxBand(330, 0.8, sr), b = fxBand(900, 0.8, sr);
  let am = 1, amT = 1, next = 0, l1 = 0, l2 = 0;
  for (let i = -4000; i < n + m; i++) {
    const w = R() * 2 - 1;
    if (--next <= 0) { next = sr * (0.006 + R() * 0.02); amT = 0.75 + R() * 0.5; }
    am += (amT - am) * 0.01;
    l1 += k * ((a(w) * 1.4 + b(w)) * am - l1); l2 += k * (l1 - l2);
    if (i >= 0) raw[i] = l2;
  }
  const out = raw.slice(0, n);
  for (let i = 0; i < m; i++) { const t = i / m; out[i] = raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t); }        // ไขว้หัวท้ายให้ต่อสนิท
  return fxLoopLevel(out, 1);
}
// จังหวะเทอร์โบติด: "วู้ม" ลมพุ่งไล่ย่านขึ้น + ใบพัดหมุนเร็วขึ้นเป็นเสียงหวีด. หนักแค่ 0.35 วิแรก ที่เหลือเบาไว้ให้เสียงอ่านคำ
const TURBO = { len: 1.3, kick: 0.1, whistle: 0.12, top: 4200, sweep: [300, 2400], rise: 0.21, on: 0.2, hold: 0.36, fall: 0.12, tail: 0.2, drive: 1.2 };
function makeTurboSamples(sr) {
  const o = TURBO;
  const n = Math.ceil(sr * o.len), out = new Float32Array(n), R = Math.random, k = 1 - Math.exp(-2 * Math.PI * o.top / sr), kr = 1 - Math.exp(-2 * Math.PI * 240 / sr);
  const f1 = 2900 * (0.92 + R() * 0.16);
  let a1 = 0, b1 = 0, l1 = 0, l2 = 0, r1 = 0, r2 = 0, ph = 0, pw = 0, am = 1, amT = 1, next = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1;
    if (--next <= 0) { next = sr * (0.004 + R() * 0.012); amT = 0.7 + R() * 0.6; }
    am += (amT - am) * 0.015;
    const up = Math.pow(Math.min(1, t / (o.rise * 3)), 1.4), g = 2 * Math.sin(Math.PI * (o.sweep[0] + (o.sweep[1] - o.sweep[0]) * up * Math.exp(-Math.max(0, t - 0.4) / 1.2)) / sr);
    a1 += g * b1; b1 += g * (w - a1 - 0.8 * b1);
    r1 += kr * (w - r1); r2 += kr * (r1 - r2);
    ph += 2 * Math.PI * (68 + 90 * Math.exp(-t / 0.06)) / sr;
    pw += 2 * Math.PI * (600 + (f1 - 600) * (1 - Math.exp(-t / 0.3))) / sr;
    const roar = Math.min(1, t / o.on) * (o.tail + (1 - o.tail) * Math.exp(-Math.max(0, t - o.hold) / o.fall));
    const y = (b1 + r2 * 2.4) * am * roar + Math.sin(ph) * o.kick * Math.min(1, t / 0.01) * Math.exp(-t / 0.12)
      + (Math.sin(pw) + 0.7 * w * Math.sin(pw)) * o.whistle * Math.min(1, t / 0.15) * Math.exp(-Math.max(0, t - 0.5) / 0.25);
    l1 += k * (y - l1); l2 += k * (l1 - l2);
    out[i] = l2;
  }
  return finishFx(out, sr, o.drive, 0.3);
}
// เทอร์โบคลาย: วาล์วระบายลม "ฟี้ว" ไล่ลง สั่นพลิ้วเล็กน้อย
const BLOW = { len: 0.8, f: [3000, 1500], flut: 0.12, rate: 17, top: 5000, on: 0.09, hold: 0.24, tau: 0.16, drive: 1.1 };
function makeBlowSamples(sr) {
  const o = BLOW;
  const n = Math.ceil(sr * o.len), out = new Float32Array(n), R = Math.random, k = 1 - Math.exp(-2 * Math.PI * o.top / sr);
  let a1 = 0, b1 = 0, l1 = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, g = 2 * Math.sin(Math.PI * (o.f[1] + (o.f[0] - o.f[1]) * Math.exp(-t / 0.16)) / sr);
    a1 += g * b1; b1 += g * ((R() * 2 - 1) - a1 - 0.7 * b1);
    ph += 2 * Math.PI * o.rate * (1 - 0.4 * t / o.len) / sr;
    l1 += k * (b1 * (1 - o.flut * Math.min(1, t / 0.08) * (0.5 + 0.5 * Math.cos(ph))) * Math.min(1, t / o.on) * Math.exp(-Math.max(0, t - o.hold) / o.tau) - l1);
    out[i] = l1;
  }
  return finishFx(out, sr, o.drive, 0.2);
}
// ยางเสียดถนนตอนเปลี่ยนเลน "เอี๊ยด": ยางลื่น-จับสลับกันถี่ ๆ = เสียงแหลมที่สั่นหยาบ ลากแล้วตกลง (ล้อสองข้างเพี้ยนกันเล็กน้อย) + เสียงครูดของผิวถนน.
// ค่าได้จากการไล่หาแบบที่เครื่องมือวัดเสียงฟังเป็น "รถดริฟต์" มากสุด: ใสหรือเรียบกว่านี้ = ลูกโป่งเสียดกัน
const SKID = { len: 0.58, f0: 974, ratio: 1.065, bend: -0.2, rise: 0.12, wob: 0.055, wobT: 0.007, rough: 0.065, rate: 39, bright: 0.59, grit: 0.42, gritF: 1400, scrub: 0.75, noisy: 0.55, top: 3350, on: 0.03, hold: 0.28, fall: 0.08, drive: 1.9 };
function makeSkidSamples(sr) {
  const o = SKID, n = Math.ceil(sr * o.len), out = new Float32Array(n), R = Math.random, hi = fxBand(o.gritF, 1, sr), low = fxBand(480, 0.7, sr), kt = 1 - Math.exp(-2 * Math.PI * o.top / sr), k0 = o.f0 * (0.94 + R() * 0.12);
  const tyres = [1, o.ratio * (0.985 + R() * 0.03)].map((r, i) => ({ r, v: i ? 0.65 : 1, ph: R() * 6, j: 0, to: 0, next: 0, late: i * 0.035, am: R() * 6 }));
  let l1 = 0, l2 = 0, z = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = R() * 2 - 1, bend = 1 - o.rise * Math.exp(-t / 0.04) + o.bend * t / o.len;
    z += 0.12 * (x - z);
    let y = 0, e = 0;
    for (const w of tyres) {
      if (--w.next <= 0) { w.next = sr * o.wobT * (0.4 + R() * 1.4); w.to = (R() - 0.5) * 2 * o.wob; }
      w.j += (w.to - w.j) * 0.03;
      w.ph += 2 * Math.PI * k0 * w.r * bend * (1 + w.j + z * o.noisy * 0.25) / sr; w.am += 2 * Math.PI * o.rate * (1 + w.j * 6) / sr;
      let s = 0, g = 1;
      for (let h = 1; h <= 5; h++, g *= o.bright) s += Math.sin(w.ph * h + h) * g;
      const env = Math.min(1, Math.max(0, t - w.late) / o.on) * Math.exp(-Math.max(0, t - o.hold - w.late) / o.fall) * (1 - o.rough * (0.5 + 0.5 * Math.sin(w.am)));
      y += s * w.v * env; e += env * w.v;
    }
    l1 += kt * (y * 0.4 + (hi(x) * o.grit + low(x) * o.scrub) * e - l1); l2 += kt * (l1 - l2);
    out[i] = l2;
  }
  return finishFx(out, sr, o.drive, 0.06);
}
const FX_LONG = { skid: makeSkidSamples, jet: makeJetSamples, boom: makeBoomSamples, turbo: makeTurboSamples, blow: makeBlowSamples, turboLoop: makeTurboLoop };   // ย่านต่ำล้วน → สร้างที่ 24 kHz พอ (เร็วขึ้นครึ่งหนึ่ง)
const FX_LOOPS = { turboLoop: 1 };                                 // เสียงวง: แบบเดียวพอ
for (const [car, P] of Object.entries(ENGINE_SOUND)) for (const k of ["lo", "hi"]) { FX_LONG[`${car}-${k}`] = (sr) => makeEngineSamples(P, P[k], sr); FX_LOOPS[`${car}-${k}`] = 1; }
const FX_TAKES = 4;           // สุ่มไว้ชนิดละ 4 แบบ เล่นถี่ ๆ แล้วไม่ซ้ำจนฟังเป็นเครื่อง
const fxTakes = {};           // ชนิด → [AudioBuffer]
function fxTake(kind, i) {
  const list = fxTakes[kind] || (fxTakes[kind] = []);
  if (!list[i]) {
    const long = FX_LONG[kind], sr = long ? 24000 : AC.sampleRate;
    const data = long ? long(sr) : makeHitSamples(HIT_SOUND[kind], sr);
    list[i] = AC.createBuffer(1, data.length, sr);
    list[i].getChannelData(0).set(data);
  }
  return list[i];
}
// สร้างเสียงไว้ก่อนในหน้าโหลด ทีละชิ้น จะได้ไม่กระตุกตอนยิงนัดแรก: fxLeft = เหลืออีกกี่ชิ้น, fxWarmStep = สร้างชิ้นถัดไป
const fxCount = (kind) => FX_LOOPS[kind] || FX_TAKES;
const fxLeft = (kinds) => kinds.reduce((n, k) => n + fxCount(k) - (fxTakes[k] || []).filter(Boolean).length, 0);
function fxWarmStep(kinds) {
  AC = AC || newAudioCtx();
  const kind = kinds.find((k) => fxLeft([k]));
  if (kind) for (let i = 0; i < fxCount(kind); i++) if (!(fxTakes[kind] || [])[i]) { fxTake(kind, i); return; }
}
function playFx(kind, vol, rate = 1) {
  try {
    AC = AC || newAudioCtx();
    if (AC.state === "suspended") AC.resume();
    const src = AC.createBufferSource(), g = AC.createGain();
    src.buffer = fxTake(kind, Math.floor(Math.random() * FX_TAKES));
    src.playbackRate.value = rate * (0.93 + Math.random() * 0.14);
    g.gain.value = vol;
    src.connect(g); g.connect(AC.destination);
    src.start();
  } catch (e) {}
}
const sfx = {
  gun:     () => { noiseBurst(0.28, 0.5, 300, 6000); beep(150, 0.18, "triangle", 0.35, -110); beep(60, 0.3, "sine", 0.3, -40); },
  misfire: () => { noiseBurst(0.03, 0.25, 2500, 9000); setTimeout(() => noiseBurst(0.025, 0.18, 3000, 9000), 70); },
  groan:   () => beep(110, 0.35, "sawtooth", 0.08, -30),
  rocket:  () => playFx("jet", 0.3),                       // จรวดพุ่งออกจากฐาน
  meteorBoom: (vol = 0.4) => playFx("boom", vol),          // ดาวระเบิด (ค่อยไว้ ให้เสียงอ่านคำเด่น)
  bombBlast: () => { noiseBurst(0.7, 0.45, 70, 3200); beep(110, 0.5, "sawtooth", 0.18, -80); beep(65, 0.8, "triangle", 0.24, -35); },
  wrong:   () => { beep(160, 0.22, "sawtooth", 0.14, -60); music.nudge(-0.12); },
  hit:     () => beep(880, 0.1, "square", 0.1, 300),
  damage:  () => { beep(90, 0.4, "sawtooth", 0.2, -50); beep(55, 0.5, "triangle", 0.18, -30); },
  over:    () => { beep(220, 0.5, "sawtooth", 0.15, -180); setTimeout(() => beep(140, 0.7, "sawtooth", 0.15, -100), 250); },
  click:   () => beep(440, 0.05, "square", 0.06),
  bulletHit: (kind = "bullet", vol = 0.55) => playFx(kind, vol),   // กระสุน/ลูกธนูถึงตัวซอมบี้
  // weapon-specific sounds
  bowShot: () => { beep(800, 0.08, "sine", 0.18, -400); noiseBurst(0.06, 0.15, 1000, 3000); },
  bowMiss: () => { noiseBurst(0.12, 0.08, 400, 1200); beep(300, 0.15, "sine", 0.06, -200); },
  pistol:  () => { noiseBurst(0.18, 0.4, 400, 5000); beep(180, 0.12, "triangle", 0.3, -120); beep(80, 0.2, "sine", 0.25, -50); },
  smg:     () => { for (let i = 0; i < 3; i++) setTimeout(() => { noiseBurst(0.12, 0.3, 500, 6000); beep(200, 0.08, "triangle", 0.22, -130); }, i * 70); },
  hmg:     () => { for (let i = 0; i < 3; i++) setTimeout(() => { noiseBurst(0.2, 0.5, 300, 4000); beep(120, 0.12, "triangle", 0.4, -80); beep(50, 0.2, "sine", 0.35, -30); }, i * 80); },
  sniper:  () => { noiseBurst(0.4, 0.7, 200, 4000); beep(90, 0.25, "triangle", 0.5, -60); beep(40, 0.4, "sine", 0.4, -20); },
  grenade: () => { beep(200, 0.1, "sine", 0.15, -100); setTimeout(() => { noiseBurst(0.5, 0.6, 100, 2000); beep(80, 0.4, "sawtooth", 0.3, -50); beep(40, 0.5, "triangle", 0.25, -20); }, 300); },
  bazooka: () => { beep(150, 0.15, "sawtooth", 0.2, -80); noiseBurst(0.3, 0.4, 200, 3000); setTimeout(() => { noiseBurst(0.6, 0.8, 80, 1500); beep(60, 0.5, "sawtooth", 0.4, -40); beep(30, 0.6, "triangle", 0.3, -15); }, 250); },
  // ปืนชุดเพิ่ม ธ.ค. 2026 — ดังไล่ตามความแรง ไม่เกินปืนข้างเคียงในลำดับ
  airgun:  () => { noiseBurst(0.06, 0.26, 700, 4200); beep(420, 0.08, "triangle", 0.16, -240); },
  revolver: () => { noiseBurst(0.24, 0.42, 280, 4600); beep(150, 0.15, "triangle", 0.32, -100); beep(66, 0.24, "sine", 0.27, -36); },
  tommy:   () => { for (let i = 0; i < 4; i++) setTimeout(() => { noiseBurst(0.11, 0.3, 380, 5200); beep(170, 0.08, "triangle", 0.24, -110); }, i * 58); },
  shotgun: () => { noiseBurst(0.34, 0.55, 160, 3400); beep(100, 0.2, "triangle", 0.38, -62); beep(48, 0.3, "sine", 0.32, -18);
                   setTimeout(() => noiseBurst(0.045, 0.13, 1500, 5200), 330); setTimeout(() => noiseBurst(0.05, 0.15, 1100, 4200), 420); },
  rifle:   () => { for (let i = 0; i < 3; i++) setTimeout(() => { noiseBurst(0.15, 0.42, 340, 5600); beep(140, 0.1, "triangle", 0.32, -95); }, i * 70); },
  flamer:  () => { playFx("jet", 0.3); noiseBurst(0.45, 0.14, 120, 900); },
  laser:   () => { beep(1500, 0.2, "sawtooth", 0.09, -1250); beep(2300, 0.12, "sine", 0.1, -1500); beep(300, 0.22, "triangle", 0.16, -180); },
  tesla:   () => { for (let i = 0; i < 6; i++) setTimeout(() => noiseBurst(0.03 + Math.random() * 0.04, 0.3, 1400, 7500), i * 42 + Math.random() * 22); beep(110, 0.34, "sawtooth", 0.13, 30); beep(55, 0.3, "square", 0.08); },
  launcher: () => { noiseBurst(0.16, 0.42, 120, 1500); beep(190, 0.16, "sine", 0.34, -130); beep(80, 0.24, "triangle", 0.28, -40); },
  cannon:  () => { noiseBurst(0.5, 0.5, 70, 1700); beep(78, 0.4, "triangle", 0.34, -44); beep(40, 0.5, "sine", 0.3, -14); },
  sizzle:  () => { for (let i = 0; i < 4; i++) setTimeout(() => noiseBurst(0.05, 0.09, 2600, 7500), i * 45 + Math.random() * 25); },   // ไหม้/ไฟฟ้าช็อตตอนโดนตัว
  click1:  () => { noiseBurst(0.03, 0.25, 2500, 9000); setTimeout(() => noiseBurst(0.025, 0.18, 3000, 9000), 70); },
  click3:  () => { for (let i = 0; i < 3; i++) setTimeout(() => { noiseBurst(0.03, 0.25, 2500, 9000); }, i * 90); },
  raceTurn: () => noiseBurst(0.13, 0.06, 900, 3600),      // เกมแข่งรถ: ล้อฟรีตอนออกตัว
  upgrade: () => { beep(523, 0.1, "square", 0.15); setTimeout(() => beep(659, 0.1, "square", 0.15), 100); setTimeout(() => beep(784, 0.15, "square", 0.15), 200); },
  // แฟนแฟร์ตอบถูก — ปุ่มปิดเสียงมีผลเฉพาะเพลงเบื้องหลัง เสียงเอฟเฟกต์ยังเล่นเสมอ
  correct: () => {
    music.nudge(0.05); // ตอบถูกติดกัน = เพลงเข้มข้นขึ้น (ค่อยๆ กลับลงเป็นค่าฐานเอง)
    [523, 659, 784].forEach((f, i) => setTimeout(() => {
      beep(f, 0.13, "square", 0.15, 80, true);
      beep(f * 2, 0.09, "triangle", 0.06, 0, true);
    }, i * 85));
    setTimeout(() => {
      beep(1047, 0.34, "square", 0.14, 0, true);
      beep(1319, 0.34, "square", 0.1, 0, true);
      beep(1568, 0.34, "triangle", 0.09, 40, true);
      noiseBurst(0.3, 0.07, 5000, 14000, true);
    }, 280);
  },
};

// เสียงเครื่องยนต์ (เกมแข่งรถ): วงรอบต่ำ + วงรอบสูงไขว้กันตามรอบเครื่อง, เข้าเกียร์ตามความเร็วจริง, ชั้นไอพ่นดังขึ้นตอนไนโตร.
// เป็นเสียงเอฟเฟกต์ → ปุ่มปิดเพลงไม่ปิดเสียงนี้; ตอนอ่านคำจีน/ไทยเบาลงเอง (duck)
const ENGINE_GEARS = [9, 17, 27, 40, 56, 76, 105];         // ความเร็วสุดของแต่ละเกียร์ (เมตร/วินาที)
const raceEngine = {
  n: null, at: 0, duckTo: 0, gear: 0, cut: 0, skidAt: 0,
  start(car) {
    if (this.n) return;
    try {
      AC = AC || newAudioCtx();
      if (AC.state === "suspended") AC.resume();
      const P = ENGINE_SOUND[car], f = AC.createBiquadFilter(), g = AC.createGain();
      const loop = (kind, to) => {
        const s = AC.createBufferSource(), v = AC.createGain();
        s.buffer = fxTake(kind, 0); s.loop = true; v.gain.value = 0;
        s.connect(v); v.connect(to); s.start();
        return { r: s.playbackRate, v: v.gain, s };
      };
      f.type = "lowpass"; f.frequency.value = 1200; g.gain.value = 0;
      const eq = AC.createBiquadFilter();                  // ดันย่านกลาง: ลำโพงมือถือเล่นต่ำกว่า ~400 Hz แทบไม่ออก เสียงรถจะหายไปใต้เพลง
      eq.type = "peaking"; eq.frequency.value = 1000; eq.Q.value = 0.6; eq.gain.value = 5;
      f.connect(eq); eq.connect(g); g.connect(AC.destination);
      this.gear = 0;
      this.n = { P, f, g, lo: loop(`${car}-lo`, f), hi: loop(`${car}-hi`, f), jet: loop("turboLoop", AC.destination) };
    } catch (e) { this.n = null; }
  },
  // v = เมตร/วินาที, boost = ไนโตรทำงาน, load = เหยียบคันเร่งแค่ไหน (0–1), rev = เบิ้ลเครื่องตอนจอด (0–1)
  set({ v = 0, boost = false, load = 0.4, rev = -1 }) {
    const now = performance.now(), n = this.n;
    if (!n || now - this.at < 40) return;
    this.at = now;
    const t = AC.currentTime, P = n.P, G = ENGINE_GEARS;
    let x = rev;
    if (rev < 0) {
      if (v > G[this.gear] * 0.98 && this.gear < G.length - 1) { this.gear++; this.cut = now + 110; }                   // เข้าเกียร์: ถอนคันเร่งแวบหนึ่ง
      else if (this.gear && v < G[this.gear - 1] * 0.84) this.gear--;
      x = v / G[this.gear] * (boost ? 1 : 0.62 + 0.16 * load);
      if (boost) load = 1;
    } else load = Math.max(0.35, rev);
    const cut = now < this.cut, quiet = now < this.duckTo ? 0.25 : 1;
    const rpm = (P.idle + (P.red - P.idle) * Math.min(1, x)) * (1 + 0.007 * Math.sin(now / 590) + 0.005 * Math.sin(now / 243)) * (cut ? 0.9 : 1);
    const w = Math.max(0, Math.min(1, (rpm - P.lo) / (P.hi - P.lo))) * Math.PI / 2, set = (p, val, tau) => p.setTargetAtTime(val, t, tau);
    for (const [s, base, gain] of [[n.lo, P.lo, Math.cos(w)], [n.hi, P.hi, Math.sin(w)]]) { set(s.r, rpm / base, 0.07); set(s.v, gain, 0.05); }
    set(n.f.frequency, 2000 + 3200 * load * load, 0.08);
    set(n.g.gain, P.vol * (0.125 + 0.11 * load + (boost ? 0.055 : 0) + (rev > 0 ? 0.09 * rev : 0)) * (cut ? 0.35 : 1) * quiet, cut ? 0.02 : 0.09);
    set(n.jet.v, boost ? 0.12 * (quiet < 1 ? 0.4 : 1) : 0, boost ? 0.12 : 0.16);
    set(n.jet.r, 0.8 + Math.min(0.7, v / 130), 0.2);
  },
  // เสียงล้อเอี๊ยดตอนเปลี่ยนเลน: ข้าม 2 เลน = ดังและลากยาวกว่า, แตะรัว ๆ ไม่ซ้อนกันจนแสบหู, เบาลงตอนกำลังอ่านคำ
  skid(car, lanes) {
    const now = performance.now(), again = now - this.skidAt < 260;
    this.skidAt = now;
    playFx("skid", (lanes > 1 ? 0.19 : 0.145) * (again ? 0.5 : 1) * (now < this.duckTo ? 0.4 : 1), ({ pickup: 0.92, moto: 1.14 }[car] || 1) * (lanes > 1 ? 0.9 : 1));
  },
  duck(sec) { this.duckTo = Math.max(this.duckTo, performance.now() + sec * 1000); },
  unduck() { this.duckTo = Math.min(this.duckTo, performance.now() + 200); },
  stop(sec = 0.12) {                                      // sec ยาว = เครื่องดับ รอบตกลงเรื่อย ๆ
    const n = this.n;
    this.n = null;
    if (!n) return;
    try {
      const t = AC.currentTime;
      n.g.gain.setTargetAtTime(0, t, sec / 2.5); n.jet.v.setTargetAtTime(0, t, 0.05);
      for (const s of [n.lo, n.hi]) { if (sec > 0.5) s.r.setTargetAtTime(0.18, t, sec / 2); s.s.stop(t + sec * 2); }
      n.jet.s.stop(t + 0.4);
    } catch (e) {}
  },
};

/* ================= Chinese speech (TTS) ================= */
function speak(text) {
  // APK: WebView ไม่มี speechSynthesis — ใช้ Google TTS ในตัวเครื่องผ่าน speakSeq แทน
  if (window.CR_OFFLINE_APP) { speakSeq([[text, "zh-CN"]]); return; }
  if (!("speechSynthesis" in window)) return;
  try {
    stopSpeech();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "zh-CN";
    u.rate = 0.85;
    const v = speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith("zh"));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) {}
}

const FEMALE_TH_VOICE = /premwadee|achara|kanya|female|google/i;

/* ================= Native device TTS (APK only) ================= */
// Android WebView ไม่มี speechSynthesis ทั้งหมด — speakSeq/speak บน APK จึง route มาที่นี่
// แล้วให้ TextToSpeech ของเครื่อง (พยายาม engine com.google.android.tts ก่อน) อ่านแทน
// ผ่าน NativeSpeech.ttsSpeak/ttsStop + event ttsdone/ttserror/ttsrange จากฝั่ง Java
function crNativeTts() {
  return window.CR_OFFLINE_APP && window.Capacitor && window.Capacitor.Plugins
    ? window.Capacitor.Plugins.NativeSpeech : null;
}
const crTtsPending = new Map(); // utteranceId -> { onEnd, onRange, len, timer }
let crTtsListenersReady = null;

function crTtsEnsureListeners() {
  const native = crNativeTts();
  if (!native) return Promise.resolve(false);
  if (!crTtsListenersReady) {
    crTtsListenersReady = Promise.all([
      native.addListener("ttsdone", ({ utteranceId }) => {
        const p = crTtsPending.get(utteranceId);
        if (p) { crTtsPending.delete(utteranceId); clearTimeout(p.timer); p.onEnd(); }
      }),
      native.addListener("ttserror", ({ utteranceId }) => {
        const p = crTtsPending.get(utteranceId);
        if (p) { crTtsPending.delete(utteranceId); clearTimeout(p.timer); p.onEnd(); }
      }),
      native.addListener("ttsrange", ({ utteranceId, start }) => {
        const p = crTtsPending.get(utteranceId);
        if (p && p.onRange) p.onRange(Math.min(1, Math.max(0, start / Math.max(1, p.len))));
      }),
    ]).then(() => true).catch(() => false);
  }
  return crTtsListenersReady;
}

// หยุดเสียงทุกประโยคค้างของ TTS เครื่อง (ใช้จาก stopSpeech — token ใหม่ทำให้ onEnd เก่าเดินต่อไม่ได้อยู่แล้ว)
function crTtsCancelAll() {
  const native = crNativeTts();
  if (!native) return;
  crTtsPending.forEach((p) => clearTimeout(p.timer));
  crTtsPending.clear();
  native.ttsStop().catch(() => {});
}

function speakSeqNative(parts, onDone, duckAll = false, onProgress) {
  const native = crNativeTts();
  if (!native || !parts.length) {
    if (duckAll) duckMusic(false);
    if (onDone) setTimeout(onDone, 0);
    return;
  }
  try { stopSpeech(); } catch (e) {}
  crTtsEnsureListeners();
  const sid = speechSeqId;
  let fired = false;
  const finish = () => {
    if (fired || sid !== speechSeqId) return;
    fired = true;
    if (duckAll) duckMusic(false);
    if (onDone) onDone();
  };
  const next = (idx) => {
    if (sid !== speechSeqId) return;
    if (idx >= parts.length) { finish(); return; }
    const [text, lang] = parts[idx];
    if (!text || !String(text).trim()) { next(idx + 1); return; }
    const isLast = idx === parts.length - 1;
    const shouldDuck = duckAll || (lang || "").startsWith("th");
    const uid = `crTts-${sid}-${idx}`;
    const settle = () => {
      const p = crTtsPending.get(uid);
      if (!p) return false;
      crTtsPending.delete(uid);
      clearTimeout(p.timer);
      return true;
    };
    const advance = () => {
      if (sid !== speechSeqId) return;
      if (shouldDuck && !duckAll) duckMusic(false);
      if (isLast) finish(); else next(idx + 1);
    };
    crTtsPending.set(uid, {
      len: String(text).length,
      onRange: onProgress && (lang || "").startsWith("zh") ? (f) => onProgress(f) : null,
      onEnd: advance,
      // กัน event หล่น: เล่นนานผิดปกติ = ถือว่าจบแล้วไปประโยคถัดไป (ttsdone ที่มาทีหลังจะถูกข้าม)
      timer: setTimeout(() => {
        if (!settle()) return;
        native.ttsStop().catch(() => {});
        advance();
      }, Math.max(6000, String(text).length * 400 + 8000)),
    });
    // ชื่อเมธอดต้องตรงกับ @PluginMethod ใน NativeSpeechPlugin.java (ttsSpeak) — เดิมเรียก
    // speakText ซึ่งไม่มีอยู่ จึงโยน TypeError ทิ้งเงียบๆ: TTS สำรองทุกจุดใน APK ไม่มีเสียง
    // (เช่นประโยคตัวอย่าง Bing ในพจนานุกรมที่ไม่มีไฟล์ mp3)
    let speaking;
    try {
      speaking = native.ttsSpeak({ text, lang: lang || "zh-CN", rate: 0.85, utteranceId: uid });
    } catch (e) {
      speaking = Promise.reject(e);
    }
    Promise.resolve(speaking)
      .then((res) => {
        if (sid !== speechSeqId) { crTtsCancelAll(); return; }
        if (!res || !res.started) { if (settle()) advance(); return; }
        if (shouldDuck) duckMusic(true, duckAll ? 120000 : 6000);
      })
      .catch(() => { if (settle()) advance(); });
  };
  next(0);
}

const MALE_TH_VOICE = /pattara|niwat|\bmale\b/i;
let speechDuckTimer = null;

function pickVoice(lang) {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang && v.lang.startsWith(lang.slice(0, 2)));
  if (!voices.length) return null;
  if (lang.startsWith("th")) {
    return voices.find((v) => FEMALE_TH_VOICE.test(v.name))
      || voices.find((v) => !MALE_TH_VOICE.test(v.name))
      || voices[0];
  }
  return voices[0];
}

function duckMusic(on, safetyMs = 6000) {
  if (!music.master || !AC || music.held) return;   // พักเกมอยู่ = เพลงต้องเงียบ
  music.master.gain.setTargetAtTime(on && !muted ? 0.2 : muted ? 0 : 1, AC.currentTime, 0.05);
  clearTimeout(speechDuckTimer);
  speechDuckTimer = on && safetyMs > 0 ? setTimeout(() => duckMusic(false), safetyMs) : null;
}

// ตัวนับรอบเสียงพูด — ทุกครั้งที่ stopSpeech() ถูกเรียก ค่าจะเพิ่มขึ้น
// ทำให้ onDone ของ utterance ที่ถูก cancel ไม่ทำงานต่อ (เช่นตอนกดข้าม/ออก)
let speechSeqId = 0;
function speakSeq(parts, onDone, duckAll = false, onProgress) {
  // APK: WebView ไม่มี speechSynthesis เลย ถ้าปล่อยไปตามเว็บเสียงจะเงียบสนิท
  // (โหมดฝึกพูดและ fallback เมื่อ mp3 หายจึงไม่มีเสียงอ่าน) — เลี่ยงไปใช้
  // TextToSpeech ของเครื่อง (engine Google) ผ่าน NativeSpeech plugin แทน
  if (window.CR_OFFLINE_APP) { speakSeqNative(parts, onDone, duckAll, onProgress); return; }
  if (!("speechSynthesis" in window) || !parts.length) {
    if (duckAll) duckMusic(false);
    if (onDone) setTimeout(onDone, 0);
    return;
  }
  try {
    stopSpeech();
    const sid = speechSeqId;
    let fired = false;
    const finish = () => {
      if (fired) return;
      fired = true;
      if (sid === speechSeqId && onDone) onDone();
    };
    parts.forEach(([text, lang], i) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = 0.85;
      const v = pickVoice(lang);
      if (v) u.voice = v;
      const last = i === parts.length - 1;
      if (onProgress && lang.startsWith("zh")) {
        u.onboundary = (event) => {
          if (sid !== speechSeqId) return;
          const length = String(text || "").length;
          if (length) onProgress(Math.min(1, Math.max(0, event.charIndex / length)));
        };
      }
      const shouldDuck = duckAll || lang.startsWith("th");
      if (shouldDuck) {
        if (lang.startsWith("th")) {
          u.volume = 1;
          if (!v || MALE_TH_VOICE.test(v.name)) u.pitch = 1.35;
        }
        u.onstart = () => duckMusic(true, duckAll ? 120000 : 6000);
        u.onend = u.onerror = () => {
          if (!duckAll || last) duckMusic(false);
          if (last) finish();
        };
      } else if (last) {
        u.onend = u.onerror = finish;
      }
      speechSynthesis.speak(u);
    });
  } catch (e) {
    if (duckAll) duckMusic(false);
    if (onDone) setTimeout(onDone, 0);
  }
}

/* Pre-generated audio files (gen_audio.py -> audio/zh|th/<word>.mp3) with TTS fallback */
const missingAudio = new Set();
// ตัดช่วงเงียบหัว-ท้ายของคลิป (edge-tts มี ~0.2s นำหน้าและ ~1s ต่อท้าย) แล้วต่อคลิปแบบไร้ช่องว่าง
function audioBounds(buf, thr = 0.015) {
  const d = buf.getChannelData(0);
  let lo = 0, hi = d.length - 1;
  while (lo < hi && Math.abs(d[lo]) < thr) lo++;
  while (hi > lo && Math.abs(d[hi]) < thr) hi--;
  return { start: Math.max(0, lo / buf.sampleRate - 0.02),
           end: Math.min(buf.duration, hi / buf.sampleRate + 0.04) };
}
const wordAudio = {
  seq: 0, srcs: [], timers: [], progressFrame: 0,
  stop() {
    this.seq++;
    if (this.progressFrame) cancelAnimationFrame(this.progressFrame);
    this.progressFrame = 0;
    this.srcs.forEach((s) => { try { s.stop(); } catch (e) {} });
    this.srcs = [];
    this.timers.forEach(clearTimeout);
    this.timers = [];
    duckMusic(false);
  },
  play(items, onDone, onProgress) {
    this.stop();
    stopSpeech();
    const token = this.seq;
    (async () => {
      const ac = AC || (AC = newAudioCtx());
      if (ac.state === "suspended") ac.resume();
      const clips = [];
      for (const it of items) {
        if (missingAudio.has(it.url)) break;
        try {
          const res = await fetch(encodeURI(it.url));
          if (!res.ok) throw 0;
          clips.push({ it, buf: await ac.decodeAudioData(await res.arrayBuffer()) });
        } catch (e) { missingAudio.add(it.url); break; }
      }
      if (this.seq !== token) return;
      let t = ac.currentTime + 0.03;
      let progressStart = 0, progressEnd = 0;
      let duckAt = Infinity, unduckAt = 0;
      for (const { it, buf } of clips) {
        const { start, end } = audioBounds(buf);
        const dur = Math.max(0.05, end - start);
        const rateValue = Number(it.playbackRate);
        const rate = Number.isFinite(rateValue) && rateValue > 0 ? rateValue : 1;
        const playDur = dur / rate;
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        src.connect(ac.destination);
        src.start(t, start, dur);
        this.srcs.push(src);
        if (onProgress && it.tts && String(it.tts[1] || "").startsWith("zh")) {
          progressStart = t;
          progressEnd = t + playDur;
        }
        if (it.duck) { duckAt = Math.min(duckAt, t); unduckAt = t + playDur; }
        t += playDur + 0.03;
      }
      const after = (delay, fn) => this.timers.push(setTimeout(() => { if (this.seq === token) fn(); }, delay));
      const rest = items.slice(clips.length);
      const duckTts = rest.length > 0 && rest.every((x) => x.duck);
      if (duckAt < Infinity) {
        const duckSafetyMs = Math.max(6000, (unduckAt - duckAt) * 1000 + 1000);
        after(Math.max(0, (duckAt - ac.currentTime) * 1000), () => duckMusic(true, duckSafetyMs));
        if (!duckTts) after(Math.max(0, (unduckAt - ac.currentTime) * 1000), () => duckMusic(false));
      }
      if (onProgress && progressEnd > progressStart) {
        onProgress(0);
        const tick = () => {
          if (this.seq !== token) return;
          const fraction = Math.min(1, Math.max(0, (ac.currentTime - progressStart) / (progressEnd - progressStart)));
          onProgress(fraction);
          if (fraction < 1) this.progressFrame = requestAnimationFrame(tick);
          else this.progressFrame = 0;
        };
        this.progressFrame = requestAnimationFrame(tick);
      }
      if (rest.length) after(Math.max(0, (t - ac.currentTime) * 1000), () =>
        speakSeq(rest.map((x) => x.tts), onDone, duckTts, onProgress));
      else if (onDone) after(Math.max(0, (t - ac.currentTime) * 1000), onDone);
    })().catch(() => {
      if (this.seq === token) speakSeq(items.map((x) => x.tts), onDone, items.length > 0 && items.every((x) => x.duck), onProgress);
    });
  },
};

function stopSpeech() {
  speechSeqId++;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  wordAudio.stop();
  // APK: WebView ไม่มี speechSynthesis — ต้องหยุด TTS ของเครื่องด้วย (เช่นตอนกดข้าม/เปลี่ยนข้อ)
  if (window.CR_OFFLINE_APP) crTtsCancelAll();
}

// ไฟล์เสียงไทยของคำศัพท์ — audio/th/<คำ>.mp3 อ่านคำแปลหลักได้แบบเดียว (ระดับ HSK ต่ำสุด)
// คำเดียวกันที่แปลต่างไปในระดับอื่น/หมวดเฉพาะ (对 "ต่อ, กับ", 上班 หมวดโรงงาน "เข้างาน / ทำงาน")
// มีไฟล์ของตัวเองใน audio/th_alt/<คำ>~<n>.mp3 ตาม window.TH_ALT (data/th_alt.js) — เลือกตามข้อความที่แสดง
function thWordUrl(key, meaning) {
  const alt = window.TH_ALT && window.TH_ALT[key];
  const n = alt && alt[String(meaning || "").trim()];
  return n ? `audio/th_alt/${key}~${n}.mp3` : `audio/th/${key}.mp3`;
}

function playWordAudio(word, parts, onDone) {
  const items = [{ url: `audio/zh/${word}.mp3`, tts: parts[0] }];
  if (parts[1]) items.push({ url: thWordUrl(word, parts[1][0]), tts: parts[1], duck: parts[1][1].startsWith("th") });
  wordAudio.play(items, onDone);
}
// เล่นเสียงคำศัพท์จีนแล้วตามด้วยคำแปล (ไฟล์ mp3 ถ้ามี, ไม่มีก็ TTS) — ใช้ตอนยิง/ตอบถูก
// 了 มีสองเสียงในตารางคำศัพท์ — คำช่วยอ่าน "le" ส่วนคำกริยา (HSK 3) อ่าน "liǎo"
// ไฟล์ 了.mp3 สร้างแบบไม่มีบริบทจึงอ่าน liǎo ดังนั้นคำช่วยใช้คีย์แยก "了-le"
// (ไฟล์นี้ตัดพยางค์ "le" จากเสียงเดียวกัน) — ใช้ร่วมทั้งโหมดยิง/ตอบถูกและโหมดฝึกฟัง
function wordAudioKey(zh, pinyin) {
  const base = String(zh || "").split(/[｜|]/)[0].trim();
  return base === "了" && String(pinyin || "").trim().toLowerCase() === "le" ? "了-le" : base;
}

// ประโยคตัวอย่างของคำศัพท์จากการ์ด HSK 3.0 (window.VOCAB_EXAMPLES, data/vocab_examples.js)
// เป็นข้อมูลส่วนตัว (ใช้ส่วนตัวเท่านั้น) — gitignore และโหลดเฉพาะ APK หรือ ?vexPreview=1
// เสียงอยู่แยกใน audio/ex/zh|th/<ประโยค>.mp3 (CozyVoice / VoiceClone) ไม่ปนกับ audio/zh|th
let vexSentSet = null;
let vexPoolCache = null;   // {level: [[zh, py, th, grammar, tokens], …]} — สร้างครั้งแรกที่ใช้
// เปิดใช้ได้เฉพาะ APK หรือ localhost ?vexPreview=1 (ตัวเดียวกับที่ใช้โหลดไฟล์)
const vexAvailable = () => !!window.CR_OFFLINE_APP ||
  (typeof POD_PREVIEW_HOST !== "undefined" && POD_PREVIEW_HOST.test(location.hostname) &&
    new URLSearchParams(location.search).get("vexPreview") === "1");
function vexLoad() {
  if (!vexAvailable() || window.VOCAB_EXAMPLES) return;
  // การตัดคำที่แก้แล้วของประโยคการ์ด — async = false ให้รันก่อน vocab_examples.js (ไม่มีไฟล์ก็ใช้แบบเดิม)
  const tokens = document.createElement("script");
  tokens.src = "data/zh_tokens_ex.js";
  tokens.async = false;
  document.head.appendChild(tokens);
  const script = document.createElement("script");
  script.async = false;
  script.src = "data/vocab_examples.js";
  script.onload = () => {
    vexSentSet = null;
    vexPoolCache = null;
    if (typeof voSentCache !== "undefined") voSentCache.clear();
    if (typeof sentHsk30SyncRow === "function") sentHsk30SyncRow();
    if ($("setup").classList.contains("active")) updateStartBtn();
  };
  document.head.appendChild(script);
}
// [[zh, pinyin, th], …] ของคำนี้ (ว่างถ้ายังไม่โหลด/ไม่มี)
function vexExamples(zh) {
  const ex = window.VOCAB_EXAMPLES;
  const base = String(zh || "").split(/[｜|]/)[0].trim();
  return (ex && ex[base]) || [];
}
// ตัวเลือก "ประโยค HSK 3.0" ในเกมประโยค: ประโยคตัวอย่างจากการ์ดเป็นคลังประโยคแยกต่อระดับ HSK
// ระดับ = ระดับต่ำสุดของคำที่ประโยคนั้นเป็นตัวอย่าง • ตัดคำแบบ greedy จากคลังคำ VOCAB (ยาวสุด 4 ตัว)
// เพื่อให้เกมเรียงประโยค/เติมคำมี tokens เหมือนประโยคปกติ (ตัดเครื่องหมายวรรคตอนทิ้ง)
function vexSegment(zh, dict) {
  return zhSplitPeople(zhFixedTokens(zh) || vexSegmentGreedy(zh, dict));
}
function vexSegmentGreedy(zh, dict) {
  const out = [];
  const runs = zh.match(/[㐀-鿿]+|[0-9A-Za-z.%]+/g) || [];
  for (const run of runs) {
    if (!/[㐀-鿿]/.test(run)) { out.push(run); continue; }
    for (let i = 0; i < run.length;) {
      let n = Math.min(4, run.length - i);
      while (n > 1 && !dict.has(run.slice(i, i + n))) n--;
      out.push(run.slice(i, i + n));
      i += n;
    }
  }
  return out;
}
function vexSentencePool(level) {
  if (!window.VOCAB_EXAMPLES || typeof VOCAB === "undefined") return [];
  if (!vexPoolCache) {
    const lvOf = new Map(), dict = new Set(), order = Object.keys(VOCAB);
    for (const lv of order) {
      for (const w of VOCAB[lv]) {
        for (const z of w[0].split("｜")) {
          const k = z.trim();
          dict.add(k);
          if (!lvOf.has(k)) lvOf.set(k, lv);
        }
      }
    }
    const best = new Map();   // zh ประโยค → [ระดับ, คำ, py, th]
    for (const [word, list] of Object.entries(window.VOCAB_EXAMPLES)) {
      const lv = lvOf.get(word);
      if (!lv) continue;
      for (const [zh, py, th] of list) {
        const prev = best.get(zh);
        if (!prev || order.indexOf(lv) < order.indexOf(prev[0])) best.set(zh, [lv, word, py, th]);
      }
    }
    vexPoolCache = {};
    for (const [zh, [lv, word, py, th]] of best) {
      (vexPoolCache[lv] = vexPoolCache[lv] || []).push(
        [zh, py, th, `ประโยคตัวอย่างของคำ ${word} (การ์ด HSK 3.0)`, vexSegment(zh, dict)]);
    }
  }
  return level === "all" ? Object.values(vexPoolCache).flat() : (vexPoolCache[level] || []);
}

// URL เสียงของประโยค: ประโยคจากการ์ดใช้ audio/ex/, ที่เหลือใช้ audio/<lang>/
function sentAudioUrl(lang, zh) {
  if (!vexSentSet && window.VOCAB_EXAMPLES) {
    vexSentSet = new Set();
    for (const list of Object.values(window.VOCAB_EXAMPLES)) for (const e of list) vexSentSet.add(e[0]);
  }
  return `audio/${vexSentSet && vexSentSet.has(zh) ? "ex/" : ""}${lang}/${zh}.mp3`;
}

// เล่นเสียงคำศัพท์จีนแล้วตามด้วยคำแปล (ไฟล์ mp3 ถ้ามี, ไม่มีก็ TTS) — ใช้ตอนยิง/ตอบถูก
function speakWordHit(w, onDone) {
  const zh = w[0].split(/[｜|]/)[0].trim();
  const audioKey = wordAudioKey(w[0], w[1]);
  const spokenZh = audioKey === "了-le" ? "le" : zh;
  const meaning = (w[2] || "").trim();
  playWordAudio(audioKey, [[spokenZh, "zh-CN"],
    ...(meaning ? [[meaning, /[\u0E00-\u0E7F]/.test(meaning) ? "th-TH" : "en-US"]] : [])], onDone);
}
// อ่านตัวอักษรจีนเดี่ยวๆ ด้วยไฟล์สำเร็จรูป audio/zh/<char>.mp3 (มี TTS สำรองให้อัตโนมัติ)
// จำเป็นเพราะ Android WebView ไม่มี speechSynthesis เลย — speak() จะเงียบใน APK
function speakChar(ch) {
  const c = String(ch || "").trim();
  if (!c) return;
  wordAudio.play([{ url: `audio/zh/${c}.mp3`, tts: [c, "zh-CN"] }]);
}
if ("speechSynthesis" in window) speechSynthesis.getVoices(); // warm up voice list

/* ============== Background music (WebAudio synth + FX bus) ============== */
// แต่ละโหมดมีเพลง 10 เพลงไม่ซ้ำกัน — music.start(mode) สับลำดับแล้วเล่นวนไม่รู้จบ
// เพลงหนึ่ง = ลูปเมโลดี้ 32 สเต็ป (null = เงียบ) เล่นซ้ำ SONG_LOOPS รอบก่อนเปลี่ยนเพลง
// ฟิลด์ต่อเพลง: bpm, wave/bassWave, melVol/bassVol/kickVol, mul=คูณระดับเสียง,
// roots เบสต่อจังหวะ (8 ค่า), kickEvery=จังหวะเตะกลอง, snare/hats เปิดปิด
// ฟิลด์ใหม่ (ตั้งที่ _XXX ต่อโหมด จะ override รายเพลงก็ได้): swing=ดีเลย์โน้ตประให้มี groove,
// pad/arp=ระดับเสียง pad/arpeggio (arp เปิดเฉพาะตอนความเข้มข้นสูง), detune=เซนต์ห่างออสซิลเลเตอร์คู่,
// base=ความเข้มข้นเริ่มต้นของ layer สำหรับ adaptive music (0..1)
const SONG_LOOPS = 6;
// วิ — เวลาตัดหางเสียงตอนเปลี่ยนเพลง (โน้ตอย่าง pad ลากยาว ~1.5 วิ ถ้าไม่ตัดจะล้นไปซ้อนเพลงถัดไป)
const SONG_FADE = 0.15;
const _MET = { wave: "triangle", bassWave: "sawtooth", melVol: 0.055, bassVol: 0.09, kickVol: 0.22, mul: 1, kickEvery: 4, snare: true, hats: true, swing: 0.07, pad: 0.034, arp: 0.032, detune: 6, base: 0.45 };
const _VOC = { wave: "square", bassWave: "triangle", melVol: 0.045, bassVol: 0.07, kickVol: 0.16, mul: 1, kickEvery: 4, snare: false, hats: true, swing: 0.05, pad: 0.032, arp: 0.03, detune: 5, base: 0.4 };
const _SEN = { wave: "triangle", bassWave: "triangle", melVol: 0.05, bassVol: 0.08, kickVol: 0.18, mul: 1, kickEvery: 4, snare: true, hats: true, swing: 0.06, pad: 0.034, arp: 0.03, detune: 6, base: 0.4 };
const _FIL = { wave: "triangle", bassWave: "sawtooth", melVol: 0.05, bassVol: 0.08, kickVol: 0.2, mul: 1, kickEvery: 4, snare: true, hats: true, swing: 0.06, pad: 0.032, arp: 0.032, detune: 6, base: 0.45 };
const _ZOM = { wave: "sawtooth", bassWave: "sawtooth", melVol: 0.045, bassVol: 0.11, kickVol: 0.26, mul: 0.5, kickEvery: 2, snare: true, hats: true, swing: 0.03, pad: 0.036, arp: 0.034, detune: 9, base: 0.65 };
const _MAT = { wave: "sine", bassWave: "sine", melVol: 0.05, bassVol: 0.06, kickVol: 0.1, mul: 1, kickEvery: 4, snare: false, hats: true, swing: 0.05, pad: 0.032, arp: 0.028, detune: 5, base: 0.35 };
const _BOM = { wave: "square", bassWave: "sawtooth", melVol: 0.05, bassVol: 0.09, kickVol: 0.24, mul: 1, kickEvery: 2, snare: true, hats: true, swing: 0.04, pad: 0.032, arp: 0.034, detune: 8, base: 0.5 };
const _TRA = { wave: "triangle", bassWave: "triangle", melVol: 0.05, bassVol: 0.075, kickVol: 0.14, mul: 1, kickEvery: 4, snare: false, hats: true, swing: 0.08, pad: 0.034, arp: 0.026, detune: 4, base: 0.3 };
const _FCD = { wave: "triangle", bassWave: "sine", melVol: 0.04, bassVol: 0.055, kickVol: 0.07, mul: 1, kickEvery: 8, snare: false, hats: false, swing: 0.1, pad: 0.038, arp: 0.02, detune: 3, base: 0.22 };
const _SQUIZ = { wave: "sine", bassWave: "sine", melVol: 0.03, bassVol: 0.035, kickVol: 0.05, mul: 0.82, kickEvery: 0, snare: false, hats: false, swing: 0.1, pad: 0.026, arp: 0.014, detune: 2, base: 0.16 };
// เกมเขียนเป็นประโยค: สงบแต่ไม่ง่วง — จังหวะกลาง 96–104 bpm, kick เบาๆ ทุกจังหวะ + hats บางๆ ให้มีชีพจร
// ทำนองเดินเป็นขั้น (major pentatonic + #4 แบบ lydian ให้รู้สึกสว่าง) ไม่มี snare, arp เปิดเบาๆ ที่ base 0.34
const _CPY = { wave: "triangle", bassWave: "sine", melVol: 0.042, bassVol: 0.06, kickVol: 0.08, mul: 1, kickEvery: 4, snare: false, hats: true, swing: 0.06, pad: 0.032, arp: 0.024, detune: 3, base: 0.34 };
const _RAC = { wave: "sawtooth", bassWave: "square", melVol: 0.042, bassVol: 0.075, kickVol: 0.24, mul: 1, kickEvery: 2, snare: true, hats: true, swing: 0, pad: 0.034, arp: 0.036, detune: 9, base: 0.5 };
const MUSIC_THEMES = {
  // เกมแข่งรถ: ซินธ์เร็ว 138–160 bpm เบสเดินทุกจังหวะ (เข้มขึ้นตามคอมโบและไนโตร)
  race: [
    { ..._RAC, bpm: 146, 
      melody: [0, 4, 7, 12, 11, 7, 4, 7, 9, 12, 16, 12, 9, 7, 4, 2,
               0, 4, 7, 12, 14, 12, 11, 7, 9, 7, 5, 4, 2, 4, 5, 7],
      roots: [0, 0, -3, -3, -7, -7, -5, -5] },
    { ..._RAC, bpm: 152, wave: "square", 
      melody: [0, null, 0, 7, null, 7, 10, 12, 10, null, 7, 5, 3, 5, 7, null,
               0, null, 0, 7, null, 7, 12, 15, 14, 12, 10, 7, 10, 7, 5, 3],
      roots: [0, 0, -4, -4, -2, -2, -5, -5] },
    { ..._RAC, bpm: 140, 
      melody: [12, null, 11, null, 7, null, 4, 7, 9, null, 7, null, 4, null, 2, 4,
               5, null, 9, null, 12, null, 9, 5, 7, null, 11, null, 14, 12, 11, 7],
      roots: [0, 0, -3, -3, -7, -7, -5, -5] },
    { ..._RAC, bpm: 156, 
      melody: [0, 3, 7, 3, 10, 7, 3, 7, 8, 3, 8, 12, 10, 8, 7, 3,
               5, 8, 12, 8, 15, 12, 8, 5, 7, 10, 14, 10, 17, 14, 10, 7],
      roots: [0, 0, -4, -4, -7, -7, -5, -5] },
    { ..._RAC, bpm: 148, wave: "square", 
      melody: [7, null, 7, 9, null, 12, null, 9, 7, null, 4, null, 7, 9, 7, 4,
               5, null, 5, 9, null, 12, null, 14, 16, 14, 12, 9, 7, null, null, 7],
      roots: [0, 0, -7, -7, -3, -3, -5, -5] },
    { ..._RAC, bpm: 160, 
      melody: [0, null, null, 2, 3, null, null, 5, 7, null, 5, null, 3, null, 2, null,
               0, null, null, 2, 3, null, 5, 7, 10, null, 8, 7, 5, 3, 2, -2],
      roots: [0, -2, -4, -5, 0, -2, -4, -5] },
    { ..._RAC, bpm: 144, wave: "triangle", 
      melody: [4, 7, 12, 16, 14, 12, 7, 12, 4, 7, 11, 14, 12, 11, 7, 4,
               9, 12, 16, 19, 16, 14, 12, 9, 7, 11, 14, 17, 16, 14, 11, 7],
      roots: [0, 0, -1, -1, -3, -3, -5, -5] },
    { ..._RAC, bpm: 150, 
      melody: [12, 10, 7, null, 12, 10, 7, null, 15, 14, 12, 10, 12, null, 7, null,
               8, 7, 5, null, 8, 7, 5, null, 12, 10, 8, 7, 10, null, null, null],
      roots: [0, 0, 0, -2, -4, -4, -2, -2] },
    { ..._RAC, bpm: 138, wave: "square", 
      melody: [0, 7, 4, 7, 12, 7, 4, 7, 2, 9, 5, 9, 14, 9, 5, 9,
               4, 11, 7, 11, 16, 11, 7, 11, 5, 12, 9, 12, 17, 16, 14, 12],
      roots: [0, 0, 2, 2, -8, -8, -7, -5] },
    { ..._RAC, bpm: 154, 
      melody: [7, null, 5, 3, null, 5, 7, null, 10, null, 7, 5, null, 7, 3, null,
               0, 3, 5, 7, null, 10, 12, null, 15, 14, 12, 10, 7, 5, 3, 0],
      roots: [0, 0, 3, 3, -2, -2, -4, -2] },
  ],
  meteor: [
    { ..._MET, bpm: 122,
      melody: [0, 3, 7, 10, 12, 10, 7, 3, 7, 10, 12, 15, 12, 10, 7, 3,
               7, 10, 15, 12, 10, 7, 3, 7, 0, 3, 7, 10, 12, 15, 17, 19],
      roots: [0, -4, -2, 0, 0, -2, -4, -2] },
    { ..._MET, bpm: 126, wave: "square",
      melody: [7, 10, 12, 15, 19, 15, 12, 10, 12, 15, 19, 22, 19, 15, 12, 10,
               7, 10, 12, 15, 17, 15, 12, 10, 12, 15, 17, 19, 15, 12, 10, 7],
      roots: [0, 0, -4, -4, -2, -2, -5, -4] },
    { ..._MET, bpm: 118, snare: false,
      melody: [3, 3, 7, 7, 10, 10, 7, 3, 5, 5, 8, 8, 12, 10, 8, 7,
               3, 3, 7, 7, 10, 10, 12, 10, 8, 7, 5, 3, 2, 0, 3, null],
      roots: [0, -2, 0, -4, -5, -4, -2, 0] },
    { ..._MET, bpm: 128,
      melody: [0, null, 3, 0, 7, null, 10, 7, 12, null, 10, 7, 3, null, 7, 3,
               0, null, 3, 0, 7, null, 10, 7, 15, 14, 12, 10, 7, 5, 3, null],
      roots: [0, 0, -5, -5, -4, -4, -2, -2] },
    { ..._MET, bpm: 124, wave: "square", bassWave: "triangle",
      melody: [12, 10, 7, 3, 7, 10, 12, 15, 14, 12, 10, 7, 10, 12, 14, 15,
               12, 10, 7, 3, 7, 10, 12, 10, 7, 5, 7, 3, 2, 0, null, null],
      roots: [0, -4, 0, -2, -5, -2, -4, 0] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._MET, bpm: 120, wave: "sawtooth", mul: 0.85,
      melody: [0, 7, 12, 7, 3, 7, 12, 7, 8, 12, 15, 12, 7, 12, 15, 12,
               5, 8, 12, 8, 3, 7, 10, 7, 2, 5, 8, 5, 7, 11, 14, 11],
      roots: [0, 0, -4, -4, -7, -9, -10, -5] },
    { ..._MET, bpm: 130, kickEvery: 2,
      melody: [12, null, 12, 10, null, 7, null, 10, 12, null, 15, null, 14, 12, 10, null,
               7, null, 7, 5, null, 3, null, 5, 7, null, 10, null, 12, null, null, null],
      roots: [0, -2, -4, -5, 0, -2, -4, -2] },
    { ..._MET, bpm: 116, wave: "triangle", swing: 0.12,
      melody: [0, 3, null, 5, 7, null, 5, 3, 10, null, 8, 7, null, 5, 3, null,
               0, 3, null, 5, 7, null, 10, 12, 15, null, 12, 10, 8, 7, 5, null],
      roots: [0, -4, -7, -5, 0, -4, -2, -5] },
    { ..._MET, bpm: 124, bassWave: "square", detune: 9,
      melody: [19, 17, 15, 12, 15, 14, 12, 10, 12, 10, 8, 7, 10, 8, 7, 3,
               5, 7, 8, 10, 12, 14, 15, 17, 19, null, 17, 15, 12, null, null, null],
      roots: [0, -2, -4, -5, -7, -5, -4, -2] },
    { ..._MET, bpm: 132, wave: "square", pad: 0.04,
      melody: [0, 12, 0, 12, 3, 15, 3, 15, 5, 17, 5, 17, 7, 19, 7, 19,
               8, 20, 8, 20, 7, 19, 7, 19, 5, 17, 3, 15, 2, 14, null, null],
      roots: [0, -4, -2, -5, 0, -4, -7, -5] },
  ],
  vocab: [
    { ..._VOC, bpm: 104,
      melody: [0, 4, 7, 4, 9, 7, 4, 0, 4, 7, 9, 12, 9, 7, 4, 2,
               0, 4, 7, 4, 9, 7, 4, 0, 2, 4, 7, 9, 7, 4, 2, 0],
      roots: [0, -3, -5, -3, 0, -3, -7, -5] },
    { ..._VOC, bpm: 110,
      melody: [0, 2, 4, 7, 9, 7, 4, 2, 0, 2, 4, 7, 12, 9, 7, 4,
               9, 7, 4, 2, 4, 7, 9, 12, 14, 12, 9, 7, 4, 2, 4, null],
      roots: [0, 0, -5, -5, -3, -3, -7, -5] },
    { ..._VOC, bpm: 100, wave: "triangle",
      melody: [4, 4, 7, 4, 9, 4, 7, 4, 5, 5, 9, 5, 12, 9, 7, 5,
               4, 4, 7, 4, 9, 4, 7, 4, 2, 4, 7, 9, 7, 4, 2, 0],
      roots: [0, -3, 0, -5, -7, -5, -3, 0] },
    { ..._VOC, bpm: 108, snare: true,
      melody: [7, 9, 12, 9, 7, 4, 7, 9, 12, 14, 16, 14, 12, 9, 7, 4,
               7, 9, 12, 9, 7, 4, 7, 9, 10, 9, 7, 4, 2, 0, 2, 4],
      roots: [0, -5, -3, -5, 0, -3, -5, -7] },
    { ..._VOC, bpm: 112, wave: "triangle", bassWave: "sawtooth",
      melody: [0, 4, 7, 9, 12, 9, 7, 4, 2, 4, 7, 9, 7, 4, 2, 0,
               0, 4, 7, 9, 12, 14, 16, 19, 16, 14, 12, 9, 7, 4, null, null],
      roots: [0, 0, -3, -3, -5, -5, -7, -3] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._VOC, bpm: 106, swing: 0.1,
      melody: [0, null, 4, 7, null, 9, 7, null, 12, null, 9, 7, 4, null, 2, null,
               0, null, 4, 7, null, 9, 12, null, 14, null, 12, 9, 7, null, null, null],
      roots: [0, 0, -7, -7, -3, -3, -5, -5] },
    { ..._VOC, bpm: 114, wave: "triangle",
      melody: [7, 7, null, 4, 7, 7, null, 9, 12, 12, null, 9, 7, null, 4, null,
               5, 5, null, 2, 5, 5, null, 7, 9, 9, 7, 5, 4, null, null, null],
      roots: [0, -5, -7, -5, 0, -5, -3, -5] },
    { ..._VOC, bpm: 98, bassWave: "sine", pad: 0.036,
      melody: [9, 7, 4, 7, 9, null, 12, null, 11, 9, 7, 9, 11, null, 14, null,
               12, 11, 9, 7, 4, null, 7, 9, 7, 4, 2, 4, 0, null, null, null],
      roots: [0, -5, -3, -7, 0, -5, -7, -5] },
    { ..._VOC, bpm: 110, snare: true, detune: 7,
      melody: [0, 4, 7, 12, null, null, 11, null, 9, null, 7, null, null, null, null, null,
               2, 5, 9, 14, null, null, 12, null, 11, null, 7, null, null, null, null, null],
      roots: [0, 0, -3, -3, -7, -7, -5, -5] },
    { ..._VOC, bpm: 116, bassWave: "sawtooth", mul: 0.9,
      melody: [12, 14, 16, 14, 12, 9, 7, 9, 12, 14, 16, 19, 16, 14, 12, null,
               9, 7, 4, 7, 9, 12, 14, 12, 9, 7, 4, 2, 0, null, null, null],
      roots: [-3, -7, 0, -5, -3, -7, -5, -5] },
  ],
  sentence: [
    { ..._SEN, bpm: 110,
      melody: [0, null, 7, null, 10, null, 7, null, 12, null, 10, 7, null, 7, 3, null,
               0, null, 7, null, 10, null, 12, null, 15, 12, 10, 7, null, null, null, null],
      roots: [0, -2, -4, -5, 0, -2, -4, -2] },
    { ..._SEN, bpm: 106,
      melody: [3, null, null, 7, null, 10, null, 7, null, 5, null, 7, null, 3, null, null,
               3, null, null, 7, null, 10, null, 12, null, 10, null, 7, null, 5, null, 3],
      roots: [0, -5, -4, -2, 0, -4, -5, -2] },
    { ..._SEN, bpm: 114, wave: "square",
      melody: [0, 3, 7, null, 12, null, 10, null, 7, 3, 5, null, 7, null, null, null,
               0, 3, 7, null, 12, null, 15, null, 12, 10, 7, 5, 3, null, null, null],
      roots: [0, -2, 0, -4, -5, -4, -2, 0] },
    { ..._SEN, bpm: 108, snare: false,
      melody: [7, null, 10, null, 12, null, 10, 7, 5, null, 7, null, 3, null, null, null,
               7, null, 10, null, 12, null, 15, 12, 10, 7, 5, 3, 2, 3, null, null],
      roots: [0, -4, -2, 0, -5, -2, -4, -2] },
    { ..._SEN, bpm: 104, bassWave: "sawtooth",
      melody: [0, null, 5, null, 7, null, 10, null, 12, null, 10, null, 7, null, 5, null,
               0, null, 5, null, 7, null, 10, null, 7, 5, 3, 2, 0, null, null, null],
       roots: [0, -5, -3, -5, 0, -5, -4, -2] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._SEN, bpm: 104, swing: 0.1,
      melody: [0, null, null, 3, null, 5, null, 7, null, null, 10, null, 7, null, 5, null,
               3, null, null, 5, null, 7, null, 10, null, 12, null, 10, 7, null, null, null],
      roots: [0, -4, -2, -5, 0, -4, -7, -5] },
    { ..._SEN, bpm: 112, wave: "sine", hats: false,
      melody: [12, null, 10, null, 7, null, 10, 12, null, null, 15, null, 12, null, null, null,
               10, null, 8, null, 7, null, 5, 7, null, null, 3, null, 0, null, null, null],
      roots: [0, -2, -4, -2, -7, -5, -4, -5] },
    { ..._SEN, bpm: 108, bassWave: "sawtooth", kickEvery: 8,
      melody: [7, null, 3, null, 0, null, 3, 5, 7, null, 8, null, 7, null, 5, null,
               3, null, 0, null, 3, null, 5, 7, 10, null, 8, 7, 5, null, null, null],
      roots: [0, 0, -4, -4, -2, -2, -5, -5] },
    { ..._SEN, bpm: 116, wave: "square", detune: 8,
      melody: [0, 3, 7, 3, null, 10, null, 7, 0, 3, 7, 3, null, 12, null, 10,
               0, 3, 8, 3, null, 12, null, 8, 7, 5, 3, 2, 0, null, null, null],
      roots: [0, 0, -4, -4, 0, 0, -5, -5] },
    { ..._SEN, bpm: 102, pad: 0.04, arp: 0.034,
      melody: [15, null, null, 12, null, null, 10, null, 12, null, null, 10, null, null, 7, null,
               8, null, null, 7, null, 5, null, 3, 5, null, 7, null, null, null, null, null],
      roots: [0, -4, -7, -5, 0, -4, -2, -5] },
  ],
  sentencequiz: [
    { ..._SQUIZ, bpm: 72,
      melody: [0, null, 4, null, 7, null, null, 4, 5, null, 9, null, 7, null, 4, null,
               0, null, 4, null, 7, null, 9, null, 7, null, 4, null, 2, null, null, null],
      roots: [0, -5, -7, -5, 0, -5, -2, -5] },
    { ..._SQUIZ, bpm: 76, wave: "triangle", mul: 0.76,
      melody: [7, null, null, 4, null, 2, null, null, 5, null, null, 2, null, 0, null, null,
               4, null, 7, null, 9, null, 7, null, 5, null, 4, null, 2, null, null, null],
      roots: [-2, -7, -5, -7, -2, -7, -4, -7] },
    { ..._SQUIZ, bpm: 70, melVol: 0.026, pad: 0.03,
      melody: [0, null, null, 5, null, null, 7, null, 9, null, 7, null, 5, null, null, null,
               4, null, null, 7, null, 9, null, 12, null, 9, null, 7, 4, null, null, null],
      roots: [0, -3, -5, -3, 0, -3, -7, -5] },
    { ..._SQUIZ, bpm: 78, swing: 0.06, mul: 0.72,
      melody: [5, null, 7, null, 9, null, null, 7, 4, null, null, 2, null, 4, null, null,
               5, null, 7, null, 9, null, 12, null, 9, null, 7, null, 5, null, null, null],
      roots: [-5, -2, -7, -2, -5, -2, 0, -2] },
    { ..._SQUIZ, bpm: 74, wave: "triangle", melVol: 0.027, bassVol: 0.03,
      melody: [0, null, 3, null, 7, null, null, 5, 3, null, null, 0, null, 2, null, null,
               0, null, 3, null, 5, null, 7, null, 10, null, 7, null, 5, null, 3, null],
      roots: [0, -4, -5, -4, 0, -4, -2, -5] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._SQUIZ, bpm: 72, wave: "triangle",
      melody: [4, null, null, null, 7, null, 9, null, 7, null, null, null, 4, null, 2, null,
               0, null, null, null, 2, null, 4, null, 7, null, null, null, null, null, null, null],
      roots: [0, 0, -3, -3, -7, -7, -5, -5] },
    { ..._SQUIZ, bpm: 76, swing: 0.14,
      melody: [0, null, 2, null, 4, null, null, 7, null, null, 4, null, 2, null, null, null,
               9, null, 7, null, 4, null, null, 2, null, null, 0, null, null, null, null, null],
      roots: [0, -5, -3, -7, 0, -5, -7, -5] },
    { ..._SQUIZ, bpm: 68, mul: 0.9, pad: 0.032,
      melody: [12, null, null, null, null, null, 9, null, null, null, 7, null, null, null, null, null,
               9, null, null, null, null, null, 7, null, null, null, 4, null, null, null, null, null],
      roots: [0, 0, -5, -5, -3, -3, -7, -7] },
    { ..._SQUIZ, bpm: 74, melVol: 0.028,
      melody: [3, null, 5, null, 7, null, null, null, 10, null, 7, null, 5, null, null, null,
               3, null, 2, null, 0, null, null, null, 2, null, 3, null, null, null, null, null],
      roots: [0, -2, -4, -5, 0, -2, -5, -5] },
    { ..._SQUIZ, bpm: 80, arp: 0.018,
      melody: [7, null, 9, null, 11, null, 12, null, null, null, 11, null, 9, null, 7, null,
               4, null, 5, null, 7, null, 9, null, null, null, 7, null, null, null, null, null],
      roots: [0, -7, -3, -5, 0, -7, -5, -5] },
  ],
  trace: [
    { ..._TRA, bpm: 96,
      melody: [0, null, 4, null, 7, null, 4, null, 5, null, 7, null, 9, null, 7, null,
               0, null, 4, null, 7, null, 12, null, 9, null, 7, null, 4, null, null, null],
      roots: [0, -3, -5, -3, 0, -3, -5, -7] },
    { ..._TRA, bpm: 90, snare: false,
      melody: [7, null, null, 9, null, 7, null, 5, null, 4, null, 2, null, 0, null, null,
               7, null, null, 9, null, 12, null, 9, null, 7, null, 5, null, 4, null, null],
      roots: [0, -5, -4, -2, 0, -5, -4, -7] },
    { ..._TRA, bpm: 100, wave: "sine",
      melody: [0, 2, 4, null, 7, null, 5, 4, 5, 7, 9, null, 12, null, 9, 7,
               9, 7, 5, null, 4, null, 2, 0, 2, 4, 7, null, 4, null, null, null],
      roots: [0, -3, 0, -5, -3, -5, -4, -2] },
    { ..._TRA, bpm: 92, bassWave: "sine",
      melody: [4, null, 7, null, 11, null, 7, null, 9, null, 7, null, 4, null, 2, null,
               4, null, 7, null, 11, null, 14, null, 11, null, 9, null, 7, null, 4, null],
      roots: [0, -4, -2, -5, 0, -4, -2, -7] },
    { ..._TRA, bpm: 98,
      melody: [0, 4, 7, 4, 9, 7, 4, 0, 5, 9, 12, 9, 7, 5, 4, 2,
               0, 4, 7, 4, 9, 7, 12, 9, 7, 5, 4, 2, 0, null, null, null],
      roots: [0, -3, -5, -3, 0, -5, -4, -2] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._TRA, bpm: 94, swing: 0.1,
      melody: [0, null, 4, null, null, 5, null, 7, null, null, 9, null, 7, null, null, null,
               5, null, 4, null, null, 2, null, 4, null, null, 0, null, null, null, null, null],
      roots: [0, -3, -7, -5, 0, -3, -5, -5] },
    { ..._TRA, bpm: 88, wave: "sine", bassWave: "sine",
      melody: [9, null, null, 7, null, null, 4, null, 7, null, null, 4, null, null, 2, null,
               4, null, null, 2, null, null, 0, null, 2, null, 4, null, null, null, null, null],
      roots: [-3, -3, -7, -7, 0, 0, -5, -5] },
    { ..._TRA, bpm: 102, kickEvery: 8, arp: 0.03,
      melody: [0, 2, 4, 7, null, 4, 7, 9, null, 7, 9, 12, null, 9, 7, 4,
               2, 4, 5, 9, null, 5, 9, 12, null, 9, 7, 4, 2, null, null, null],
      roots: [0, -5, -3, -7, -5, -3, -7, -5] },
    { ..._TRA, bpm: 92, pad: 0.04, detune: 5,
      melody: [12, null, null, null, 11, null, 9, null, 7, null, null, null, 9, null, 11, null,
               12, null, null, null, 14, null, 12, null, 11, null, 9, null, 7, null, null, null],
      roots: [0, -4, -3, -5, 0, -4, -7, -5] },
    { ..._TRA, bpm: 96, bassWave: "sawtooth", bassVol: 0.06,
      melody: [4, null, 7, null, 4, null, 2, 0, null, null, 2, null, 4, null, null, null,
               7, null, 9, null, 7, null, 4, 2, null, null, 4, null, 0, null, null, null],
      roots: [0, 0, -7, -7, -5, -5, -3, -5] },
  ],
  fillblank: [
    { ..._FIL, bpm: 112,
      melody: [7, 7, 10, 7, 12, null, 10, 7, 9, 9, 12, 9, 14, 12, 9, 7,
               7, 7, 10, 7, 12, null, 14, 15, 12, 10, 7, 3, 7, null, null, null],
      roots: [0, -5, -3, -5, 0, -4, -2, -4] },    { ..._FIL, bpm: 118, wave: "square",
      melody: [7, 10, 7, 10, 12, 10, 7, 10, 9, 12, 9, 12, 14, 12, 9, 12,
               10, 12, 10, 12, 15, 12, 10, 12, 14, 15, 14, 12, 10, 9, 7, null],
      roots: [0, 0, -4, -4, -5, -5, -2, -2] },
    { ..._FIL, bpm: 110, bassWave: "triangle",
      melody: [5, 7, 9, 7, 12, 9, 7, 5, 7, 9, 12, 14, 12, 9, 7, 5,
               5, 7, 9, 7, 12, 9, 7, 5, 9, 7, 5, 3, 2, 0, null, null],
      roots: [0, -3, -5, -3, 0, -5, -7, -5] },
    { ..._FIL, bpm: 108, snare: false,
      melody: [12, null, 12, null, 14, null, 12, 10, 9, null, 9, null, 10, null, 9, 7,
               12, null, 12, null, 14, null, 15, 14, 12, 10, 9, 7, 5, 7, null, null],
      roots: [0, -2, -4, -2, 0, -4, -5, -4] },
    { ..._FIL, bpm: 116,
      melody: [7, 7, 7, 10, 9, 9, 9, 12, 10, 10, 10, 14, 12, 10, 9, 7,
               14, 14, 14, 12, 10, 10, 10, 9, 7, 9, 10, 12, 10, 9, 7, null],
      roots: [0, 0, -5, -5, -4, -4, -2, 0] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._FIL, bpm: 114, swing: 0.08,
      melody: [7, null, 10, 12, 10, null, 7, 5, 7, null, 10, 12, 14, null, 12, 10,
               9, null, 12, 14, 12, null, 9, 7, 5, 7, 9, 10, 9, null, null, null],
      roots: [0, -2, -5, -4, 0, -2, -4, -5] },
    { ..._FIL, bpm: 120, wave: "sawtooth", mul: 0.8,
      melody: [12, 10, 12, 15, 12, 10, 7, null, 12, 10, 12, 17, 15, 12, 10, null,
               9, 7, 9, 12, 10, 9, 7, 5, 7, 9, 10, 12, 14, null, null, null],
      roots: [0, 0, -2, -2, -5, -5, -4, -4] },
    { ..._FIL, bpm: 106, snare: false, bassWave: "sine",
      melody: [5, null, 9, null, 12, null, 9, 5, 7, null, 10, null, 14, null, 10, 7,
               9, null, 12, null, 15, null, 12, 9, 10, 9, 7, 5, 3, null, null, null],
      roots: [-4, -4, -2, -2, 0, 0, -5, -5] },
    { ..._FIL, bpm: 116, kickEvery: 2,
      melody: [7, 7, null, 10, null, 12, null, 10, 9, 9, null, 12, null, 14, null, 12,
               10, 10, null, 14, null, 15, null, 14, 12, null, 10, null, 9, null, 7, null],
      roots: [0, -4, -2, -5, 0, -4, -2, -2] },
    { ..._FIL, bpm: 110, wave: "square", detune: 8,
      melody: [14, 12, 10, 9, 7, 9, 10, 12, 10, 9, 7, 5, 3, 5, 7, 9,
               10, null, 9, null, 7, null, 5, null, 7, 9, 10, 12, 7, null, null, null],
      roots: [0, -5, -4, -2, 0, -5, -7, -5] },
  ],
  zombie: [
    { ..._ZOM, bpm: 122, kickEvery: 4,
      melody: [0, 3, 5, 3, 0, 3, 5, 7, 8, 7, 5, 3, 5, 3, 2, 0,
               0, 3, 5, 3, 0, 3, 5, 7, 10, 8, 7, 5, 3, 5, 3, 0],
      roots: [0, 0, -2, -2, -4, -4, -2, -2] },
    { ..._ZOM, bpm: 118, kickEvery: 4,
      melody: [0, 0, 3, 0, 5, 0, 3, 0, 7, 0, 5, 0, 3, 0, 2, 0,
               8, 0, 7, 0, 5, 0, 3, 0, 5, 0, 3, 0, 2, 0, 1, 0],
      roots: [0, 0, 0, -4, -4, 0, -2, -2] },
    { ..._ZOM, bpm: 126, kickEvery: 4,
      melody: [10, 8, 7, 5, 7, 8, 10, 12, 10, 8, 7, 5, 3, 5, 3, 2,
               0, 3, 5, 7, 8, 7, 5, 3, 5, 7, 8, 10, 8, 7, 5, 3],
      roots: [0, -2, 0, -2, -4, -2, -5, -4] },
    { ..._ZOM, bpm: 116, wave: "square", kickEvery: 4,
      melody: [0, 3, 0, 5, 0, 3, 0, 2, 0, 3, 0, 5, 0, 7, 0, 5,
               8, 5, 8, 7, 5, 7, 5, 3, 2, 3, 2, 0, 2, 0, null, 0],
      roots: [0, 0, -5, -5, -4, -4, -4, -2] },
    { ..._ZOM, bpm: 130, mul: 0.7,
      melody: [5, 3, 2, 0, 3, 5, 7, 8, 10, 8, 7, 5, 7, 5, 3, 2,
               5, 3, 2, 0, 3, 5, 7, 8, 12, 10, 8, 7, 5, 3, 2, 0],
      roots: [-2, -2, 0, 0, -5, -5, -4, -2] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._ZOM, bpm: 120, kickEvery: 4,
      melody: [0, 1, 0, null, 0, 1, 3, null, 0, 1, 0, null, 6, 5, 3, 1,
               0, 1, 0, null, 0, 1, 3, null, 7, 6, 5, 3, 1, 0, null, null],
      roots: [0, 0, 1, 1, 0, 0, -2, -1] },
    { ..._ZOM, bpm: 128, kickEvery: 4, wave: "square",
      melody: [7, null, 7, 8, 7, null, 5, 3, 7, null, 7, 8, 10, 8, 7, null,
               3, null, 3, 5, 3, null, 2, 0, 2, 3, 5, 7, 8, 7, 5, null],
      roots: [0, -4, -2, -5, 0, -4, -7, -5] },
    { ..._ZOM, bpm: 112, kickEvery: 4, swing: 0.08,
      melody: [0, null, null, 3, null, null, 6, null, 5, null, null, 3, null, null, 1, null,
               0, null, null, 3, null, null, 7, null, 8, null, 6, null, 5, null, null, null],
      roots: [0, 0, 0, 0, -4, -4, -6, -5] },
    { ..._ZOM, bpm: 132, mul: 0.6,
      melody: [12, 11, 10, 9, 8, 7, 6, 5, 7, 8, 10, 12, 15, 12, 10, 8,
               12, 11, 10, 9, 8, 7, 5, 3, 5, 7, 8, 7, 5, 3, 2, 0],
      roots: [0, -1, -2, -4, 0, -1, -5, -4] },
    { ..._ZOM, bpm: 124, kickEvery: 4, bassWave: "square",
      melody: [0, 3, 7, 3, 0, 3, 8, 3, 0, 3, 7, 3, 0, 2, 6, 2,
               0, 3, 7, 3, 0, 3, 8, 3, 10, 8, 7, 6, 7, null, null, null],
      roots: [0, 0, -4, -4, 0, 0, -6, -5] },
  ],
  matching: [
    { ..._MAT, bpm: 92,
      melody: [0, null, null, 7, null, null, 5, null, 9, null, 7, null, 5, null, null, null,
               0, null, null, 7, null, null, 9, null, 12, null, 10, 7, null, null, null, null],
      roots: [0, -5, -4, -2, 0, -5, -4, -7] },
    { ..._MAT, bpm: 88,
      melody: [0, null, 4, null, 7, null, null, null, 9, null, 7, null, 4, null, null, null,
               0, null, 4, null, 7, null, null, null, 5, null, 4, null, 2, null, null, null],
      roots: [0, 0, -5, -5, -4, -4, -2, -5] },
    { ..._MAT, bpm: 90, wave: "triangle",
      melody: [7, null, null, null, 9, null, 7, null, 5, null, null, null, 4, null, 2, null,
               7, null, null, null, 12, null, 9, null, 7, null, 5, null, null, null, null, null],
      roots: [0, -5, -3, -5, -7, -5, -4, -2] },
    { ..._MAT, bpm: 96, hats: false,
      melody: [0, null, null, 5, null, 7, null, null, null, 9, null, 7, null, 5, null, null,
               4, null, null, 9, null, 7, null, null, null, 5, null, 4, null, 2, null, null],
      roots: [0, -4, -5, -4, 0, -2, -5, -7] },
    { ..._MAT, bpm: 86, kickEvery: 8,
      melody: [12, null, null, null, 10, null, 9, null, 7, null, null, null, 5, null, null, null,
               9, null, null, null, 7, null, 5, null, 4, null, 2, null, 0, null, null, null],
      roots: [-5, -5, 0, 0, -4, -4, -5, -7] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._MAT, bpm: 90, swing: 0.1,
      melody: [4, null, null, 7, null, 9, null, null, 7, null, null, 4, null, 2, null, null,
               0, null, null, 2, null, 4, null, null, 7, null, null, null, null, null, null, null],
      roots: [0, -3, -7, -5, 0, -3, -5, -5] },
    { ..._MAT, bpm: 94, wave: "triangle", kickEvery: 8,
      melody: [12, null, 9, null, 7, null, 9, null, 12, null, 14, null, 12, null, null, null,
               9, null, 7, null, 4, null, 7, null, 9, null, 7, null, null, null, null, null],
      roots: [0, -5, -7, -5, -3, -5, -7, -5] },
    { ..._MAT, bpm: 84, pad: 0.036,
      melody: [0, null, null, null, 4, null, null, null, 7, null, null, null, 11, null, null, null,
               9, null, null, null, 7, null, null, null, 4, null, null, null, 2, null, null, null],
      roots: [0, 0, -3, -3, -7, -7, -5, -5] },
    { ..._MAT, bpm: 98, detune: 6,
      melody: [7, 9, null, 7, 4, null, 2, null, 4, 7, null, 4, 2, null, 0, null,
               2, 4, null, 7, 9, null, 7, null, 4, 2, null, 0, null, null, null, null],
      roots: [0, -5, -3, -7, 0, -5, -7, 0] },
    { ..._MAT, bpm: 88, bassWave: "triangle",
      melody: [5, null, null, 4, null, null, 2, null, 0, null, null, null, 2, null, 4, null,
               7, null, null, 5, null, null, 4, null, 2, null, null, null, null, null, null, null],
      roots: [-7, -7, 0, 0, -5, -5, 0, 0] },
  ],
  bomb: [
    { ..._BOM, bpm: 134,
      melody: [12, 12, 15, 12, 10, 12, 10, 7, 12, 12, 15, 17, 15, 12, 10, 7,
               12, 12, 15, 12, 19, 17, 15, 12, 10, 12, 14, 15, 12, 10, 7, 5],
      roots: [0, 0, -2, 0, -4, 0, -2, 0] },
    { ..._BOM, bpm: 140, wave: "sawtooth", kickEvery: 4,
      melody: [12, 14, 12, 10, 12, 10, 9, 7, 12, 14, 15, 17, 19, 17, 15, 14,
               12, 14, 12, 10, 12, 10, 9, 7, 10, 9, 7, 5, 7, 5, 3, 2],
      roots: [0, -2, 0, -2, -4, -2, 0, -5] },
    { ..._BOM, bpm: 130, bassWave: "square", kickEvery: 4,
      melody: [15, 12, 15, 12, 17, 15, 12, 10, 14, 12, 14, 12, 15, 14, 12, 10,
               12, 15, 12, 19, 17, 15, 17, 19, 20, 19, 17, 15, 14, 12, 10, 7],
      roots: [0, 0, -4, -4, -2, -2, -5, -4] },
    { ..._BOM, bpm: 144, kickEvery: 4,
      melody: [7, 10, 12, 10, 14, 12, 10, 7, 9, 12, 14, 12, 15, 14, 12, 9,
               7, 10, 12, 10, 14, 12, 10, 7, 17, 15, 14, 12, 10, 9, 7, 5],
      roots: [0, -4, 0, -4, -5, -4, -2, -4] },
    { ..._BOM, bpm: 138, wave: "sawtooth", bassWave: "square", kickEvery: 4,
      melody: [12, 12, 12, 15, 14, 14, 14, 17, 15, 15, 15, 19, 17, 15, 14, 12,
               19, 19, 19, 17, 15, 15, 15, 14, 12, 14, 15, 17, 15, 14, 12, 10],
      roots: [0, 0, -2, -2, 0, 0, -4, -5] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._BOM, bpm: 136, kickEvery: 4,
      melody: [12, null, 12, null, 13, null, 12, null, 15, null, 13, 12, 10, null, 8, null,
               12, null, 12, null, 13, null, 15, null, 17, 15, 13, 12, 10, 8, 7, null],
      roots: [0, 0, 1, 1, 0, 0, -2, -1] },
    { ..._BOM, bpm: 142, wave: "sawtooth", kickEvery: 2,
      melody: [7, 10, 12, 7, 10, 12, 15, 10, 12, 15, 17, 12, 15, 14, 12, 10,
               7, 10, 12, 7, 10, 12, 15, 10, 17, 15, 14, 12, 10, 9, 7, null],
      roots: [0, -2, -4, -5, 0, -2, -5, -4] },
    { ..._BOM, bpm: 128, swing: 0.06,
      melody: [0, null, 0, 3, null, 0, 5, null, 0, null, 0, 6, null, 5, 3, null,
               0, null, 0, 3, null, 0, 7, null, 8, 7, 6, 5, 3, null, null, null],
      roots: [0, 0, 0, 0, -4, -4, -2, -1] },
    { ..._BOM, bpm: 146, kickEvery: 4, detune: 10,
      melody: [19, 17, 15, 14, 15, 14, 12, 10, 12, 10, 8, 7, 8, 7, 5, 3,
               5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 19, 17, 15, null, null, null],
      roots: [0, -4, -5, -7, -5, -4, -2, 0] },
    { ..._BOM, bpm: 132, kickEvery: 4, pad: 0.04,
      melody: [12, 15, 12, 15, 12, 15, 12, 15, 13, 17, 13, 17, 13, 17, 13, 17,
               15, 19, 15, 19, 14, 17, 14, 17, 12, 15, 12, 15, 11, 14, 11, null],
      roots: [0, 0, 1, 1, 3, 2, 0, -1] },
  ],
  // เกมทายแฟลชการ์ด — นุ่มเบาแบบเพลงเด็ก (โทนเดียวกับ _MAT) เมโลดี้ pentatonic
  // เกมทายแฟลชการ์ด: เพลงสบาย ๆ แนวโลไฟ — ช้า (78–88 bpm) โน้ตห่าง สเกลเพนทาโทนิก A เมเจอร์
  // คอร์ดหลัก I / IV / V / vi / ii, กลองเบามาก ไม่มีไฮแฮต/สแนร์, ความเข้มฐานต่ำ (arp ไม่โผล่ตอนเล่นปกติ)
  copy: [
    { ..._CPY, bpm: 98,
      melody: [0, null, 2, 4, null, 7, null, 4, 2, null, 4, 7, 9, null, 7, null,
               4, null, 7, 9, null, 12, null, 9, 7, null, 4, 2, 4, null, null, null],
      roots: [0, -5, -3, -7, 0, -5, -4, -7] },
    { ..._CPY, bpm: 102, wave: "sine", melVol: 0.046,
      melody: [7, null, 9, null, 7, 4, null, 2, 4, null, null, 7, null, 9, null, null,
               12, null, 11, null, 9, null, 7, null, 9, null, 7, 4, null, null, null, null],
      roots: [0, -3, -7, -5, 0, -3, -8, -5] },
    { ..._CPY, bpm: 96, kickEvery: 8, kickVol: 0.07,
      melody: [4, null, null, 2, 0, null, 2, null, 4, null, 7, null, 6, null, 7, null,
               9, null, null, 7, 4, null, 2, null, 4, null, null, null, null, null, null, null],
      roots: [0, 0, 2, 2, -3, -3, -5, -5] },
    { ..._CPY, bpm: 104, bassWave: "triangle",
      melody: [0, 4, 7, null, 9, null, 7, 4, 5, null, 4, 2, null, 2, 4, null,
               7, null, 9, 11, 12, null, 11, 9, 7, null, 4, null, 2, null, null, null],
      roots: [0, -3, -7, -5, 0, -3, -7, -2] },
    { ..._CPY, bpm: 100, arp: 0.028,
      melody: [9, null, 7, null, 4, null, 7, 9, 12, null, null, 9, 7, null, null, null,
               9, null, 7, null, 4, null, 2, 4, 0, null, 2, null, 4, null, null, null],
      roots: [-3, -3, -7, -7, 0, 0, -5, -5] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._CPY, bpm: 100, swing: 0.08,
      melody: [2, null, 4, null, 7, null, null, 9, null, 7, 4, null, 2, null, null, null,
               4, null, 7, null, 9, null, null, 12, null, 9, 7, null, 4, null, null, null],
      roots: [-5, -5, 0, 0, -3, -3, -7, -5] },
    { ..._CPY, bpm: 96, wave: "sine", kickEvery: 8,
      melody: [12, null, 9, 7, null, 9, null, null, 7, null, 4, 2, null, 4, null, null,
               9, null, 7, 4, null, 2, null, null, 0, null, 2, null, 4, null, null, null],
      roots: [0, -3, -7, -5, 0, -3, -5, -5] },
    { ..._CPY, bpm: 104, arp: 0.03, bassWave: "triangle",
      melody: [0, 4, 7, 9, null, 7, null, 4, 2, 4, 7, 9, null, 11, null, 9,
               7, 9, 11, 12, null, 11, null, 9, 7, null, 4, null, 2, null, null, null],
      roots: [0, -5, -3, -7, 0, -5, -7, -7] },
    { ..._CPY, bpm: 98, pad: 0.038, detune: 4,
      melody: [4, null, null, 6, null, 7, null, null, 9, null, null, 7, null, 6, null, null,
               4, null, null, 2, null, 0, null, null, 2, null, null, 4, null, null, null, null],
      roots: [0, 2, 0, 2, -3, -5, 0, 0] },
    { ..._CPY, bpm: 102, wave: "sine", melVol: 0.046,
      melody: [7, null, 7, 9, null, 7, 4, null, 5, null, 5, 7, null, 5, 2, null,
               4, null, 4, 5, null, 4, 0, null, 2, null, 4, null, 0, null, null, null],
      roots: [0, -7, -5, 0, -3, -7, -5, 0] },
  ],
  flashcards: [
    { ..._FCD, bpm: 84,
      melody: [4, null, 7, null, 9, null, 7, 4, 2, null, 4, null, null, null, null, null,
               9, null, 7, null, 5, null, 4, 2, 4, null, null, null, null, null, null, null],
      roots: [0, 0, -3, -3, -7, -7, -5, -5] },
    { ..._FCD, bpm: 80, wave: "sine",
      melody: [12, null, null, 9, null, 7, null, null, 9, null, 7, null, 4, null, null, null,
               7, null, 4, null, 2, null, 0, null, 2, null, 4, null, null, null, null, null],
      roots: [0, 0, -5, -5, -3, -3, -7, -5] },
    { ..._FCD, bpm: 88, kickEvery: 4, kickVol: 0.06,
      melody: [0, null, 4, null, 7, null, 4, null, 9, null, 7, 4, null, null, 2, null,
               2, null, 5, null, 9, null, 5, null, 4, null, 2, null, null, null, null, null],
      roots: [0, 0, 0, 0, -10, -10, -5, -5] },
    { ..._FCD, bpm: 78, wave: "sine", pad: 0.042, melVol: 0.036,
      melody: [9, null, null, null, 7, null, 9, null, 12, null, null, null, 9, null, null, null,
               7, null, null, 4, null, null, 2, null, 4, null, null, null, null, null, null, null],
      roots: [-7, -7, -7, -7, 0, 0, 0, 0] },
    { ..._FCD, bpm: 86,
      melody: [0, null, 4, null, 9, null, null, 7, 4, null, null, null, 2, null, 0, null,
               11, null, null, 7, null, 4, null, 2, 4, null, null, null, null, null, null, null],
      roots: [-3, -3, -3, -3, -5, -5, -5, -5] },
    // — เพลง 6–10 (Nov 2026) —
    { ..._FCD, bpm: 82, wave: "sine",
      melody: [7, null, null, 4, null, null, 2, null, 4, null, null, null, null, null, null, null,
               9, null, null, 7, null, null, 4, null, 7, null, null, null, null, null, null, null],
      roots: [0, 0, -5, -5, -3, -3, -7, -7] },
    { ..._FCD, bpm: 86, kickEvery: 4, kickVol: 0.05,
      melody: [0, null, 2, null, 4, null, null, 7, null, null, null, null, 4, null, 2, null,
               0, null, 2, null, 4, null, null, 9, null, null, 7, null, null, null, null, null],
      roots: [0, -3, -7, -5, 0, -3, -5, -5] },
    { ..._FCD, bpm: 78, pad: 0.044, melVol: 0.034,
      melody: [11, null, null, null, 9, null, null, null, 7, null, null, null, 4, null, null, null,
               9, null, null, null, 7, null, null, null, 4, null, 2, null, null, null, null, null],
      roots: [-7, -7, -5, -5, 0, 0, -3, -3] },
    { ..._FCD, bpm: 84, swing: 0.14, arp: 0.024,
      melody: [4, null, 7, 9, null, null, 7, null, 4, null, 2, null, null, null, 0, null,
               2, null, 4, 7, null, null, 9, null, 7, null, 4, null, null, null, null, null],
      roots: [0, 0, -3, -3, -5, -5, -7, -5] },
    { ..._FCD, bpm: 80, wave: "triangle", bassWave: "triangle",
      melody: [12, null, null, 9, null, null, null, 7, null, null, 4, null, null, null, null, null,
               7, null, null, 9, null, null, null, 12, null, null, 14, null, null, null, null, null],
      roots: [0, -5, -3, -7, 0, -5, -7, -7] },
  ],
};
// ปริมาณส่ง FX ของแต่ละ layer (โครงสร้างคงที่ — ตั้งครั้งเดียว ไม่ต้องแก้รายเพลง)
// วิ — ลำโพงมือถือเล่นเสียงต่ำกว่า ~90 Hz ไม่ได้: เบสมี sub ครึ่งความถี่ (~55 Hz) ทุกจังหวะ
// และ kick ไล่ลงถึง 44 Hz → ลำโพงไม่สามารถขยับตามได้ จะ "คราง/แตกรั่ว" ออกมาเป็นเสียง noise
// ตลอดทั้งเพลง (ทุกโหมด ฟังไม่เจอใน Chrome บนคอมเพราะลำโพง/หูฟังใหญ่กว่า)
// จึงตัดความถี่ต่ำทิ้งก่อนเข้า limiter ด้วย highpass 2 ตัวต่อกัน (24 dB/oct)
// เบสจริง (110 Hz) แทบไม่ลด (~-2.7 dB) แต่ sub/kick ที่ทำให้เกิด noise หายไป >16 dB
const MUSIC_HP = 78;
// วิ — เมื่อตัด rumble ออก เพลงจะดังขึ้น ~1.2 dB (limiter ทำงานน้อยลง) จึงชดเชยด้วย trim
// เพื่อให้ระดับเสียง/พีคใกล้เคียงของเดิม (ไม่ให้ผู้เล่นรู้สึกว่าเพลงเปลี่ยนความดัง)
const MUSIC_TRIM = 0.85;
const MUSIC_LEVEL = { race: 0.6 };                        // โหมดที่เพลงต้องเบาลง (เกมแข่งรถ: เพลงเต็มกลบเสียงเครื่องยนต์มิด)
// ตั้งเวลาโน้ตล่วงหน้ากี่วิ — มือถือเผื่อมากขึ้น เพราะ setInterval ของเธรดหลักสะดุดนานกว่าบนเครื่องช้า
const MUSIC_AHEAD = AUDIO_LITE ? 0.4 : 0.2;
const LAYER_FX = {
  drums: { rev: 0.06, dly: 0 }, bass: { rev: 0.03, dly: 0 }, pad: { rev: 0.55, dly: 0.05 },
  arp: { rev: 0.3, dly: 0.45 }, lead: { rev: 0.22, dly: 0.32 }, perc: { rev: 0.16, dly: 0 },
};
const music = {
  playing: false, timer: null, step: 0, nextTime: 0, loopCount: 0,
  themeName: "meteor", theme: MUSIC_THEMES.meteor[0],
  songs: MUSIC_THEMES.meteor, order: [0], orderPos: 0, stepsLeft: 0,
  stepDur: 60 / 140 / 4,
  intensity: 0.5, baseIntensity: 0.5,
  voices: [], // เสียงที่ยังดังอยู่ (gain + เวลาจบ) สำหรับตัดหางตอนเปลี่ยนเพลง
  human: () => (Math.random() - 0.5) * 0.008, // ขยับจังหวะกลองเล็กน้อยให้ไม่แข็งเหมือนเครื่อง
  // convolver กิน CPU — ปิด reverb บนมือถือ/แท็บเล็ต และเครื่องที่มี 4 คอร์หรือน้อยกว่า
  revOn: () => !AUDIO_LITE && !(navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4),
  // impulse response ของ reverb สร้างเองจาก noise (ไม่ใช้ไฟล์) — decay ยิ่งมาก หางยิ่งสั้น
  makeIR(dur, decay) {
    const ac = AC, len = Math.ceil(ac.sampleRate * dur);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  },
  // สายสัญญาณ: layer → dry + ส่ง reverb/ดีเลย์ (ping-pong) → master (mute/duck) → limiter → destination
  buildGraph() {
    const ac = AC;
    this.master = ac.createGain();
    this.master.gain.value = muted ? 0 : 1;
    this.limiter = ac.createDynamicsCompressor();
    this.limiter.threshold.value = -12; this.limiter.knee.value = 6; this.limiter.ratio.value = 5;
    this.limiter.attack.value = 0.004; this.limiter.release.value = 0.22;
    // highpass 2 ชั้น: ตัด rumble ที่ลำโพงมือถือทำไม่ได้ (ต้นเหตุเสียง noise ตลอดเพลง)
    this.hp1 = ac.createBiquadFilter(); this.hp1.type = "highpass"; this.hp1.Q.value = 0.7;
    this.hp2 = ac.createBiquadFilter(); this.hp2.type = "highpass"; this.hp2.Q.value = 0.7;
    this.hp1.frequency.value = MUSIC_HP; this.hp2.frequency.value = MUSIC_HP;
    this.trim = ac.createGain(); this.trim.gain.value = MUSIC_TRIM;
    this.master.connect(this.hp1); this.hp1.connect(this.hp2);
    this.hp2.connect(this.trim); this.trim.connect(this.limiter);
    this.limiter.connect(ac.destination);

    // reverb ปิด = ไม่สร้าง convolver เลย (ตั้ง gain ขาออกเป็น 0 ไม่ช่วย — convolver ยังคำนวณเต็มทุกเฟรม)
    this.rev = null;
    if (this.revOn()) {
      this.rev = ac.createConvolver();
      this.rev.buffer = this.makeIR(1.5, 3.4);
      this.revLP = ac.createBiquadFilter();
      this.revLP.type = "lowpass"; this.revLP.frequency.value = 3800;
      this.revOut = ac.createGain();
      this.revOut.gain.value = 0.8;
      this.rev.connect(this.revLP); this.revLP.connect(this.revOut); this.revOut.connect(this.master);
    }

    this.dlyL = ac.createDelay(1); this.dlyR = ac.createDelay(1);
    this.dlyFB = ac.createGain(); this.dlyFB.gain.value = 0.32;
    this.dlyLP = ac.createBiquadFilter();
    this.dlyLP.type = "lowpass"; this.dlyLP.frequency.value = 2400;
    const panL = ac.createStereoPanner(), panR = ac.createStereoPanner();
    panL.pan.value = -0.7; panR.pan.value = 0.7;
    this.dlyIn = ac.createGain();
    this.dlyIn.connect(this.dlyL);
    this.dlyL.connect(panL); panL.connect(this.master);
    this.dlyL.connect(this.dlyR); this.dlyR.connect(panR); panR.connect(this.master);
    this.dlyR.connect(this.dlyLP); this.dlyLP.connect(this.dlyFB); this.dlyFB.connect(this.dlyL);

    this.layers = {};
    for (const name of Object.keys(LAYER_FX)) {
      const g = ac.createGain(), fx = LAYER_FX[name];
      g.connect(this.master);
      if (fx.rev && this.rev) { const s = ac.createGain(); s.gain.value = fx.rev; g.connect(s); s.connect(this.rev); }
      if (fx.dly) { const s = ac.createGain(); s.gain.value = fx.dly; g.connect(s); s.connect(this.dlyIn); }
      this.layers[name] = g;
    }
  },
  getAC() {
    AC = AC || newAudioCtx();
    if (AC.state === "suspended") AC.resume();
    if (!this.master) this.buildGraph();
    return AC;
  },
  // โน้ตหนึ่งตัว: ออสซิลเลเตอร์คู่ detune (กว้าง/มีมิติ) + filter envelope + ADSR + pan
  // opts: layer, pan, slide, detune, attack/hold/release, cutoff/q, sub (เสียงซับของเบส)
  tone(freq, t, dur, type, vol, opts = {}) {
    if (!freq) return;
    const ac = this.getAC();
    const { layer = "lead", pan = 0, slide = 0, detune = 0, attack = 0.008, hold = 0.6,
            release = 0.14, cutoff = 2400, q = 0.9, sub = 0 } = opts;
    const bus = (this.layers && this.layers[layer]) || this.master;
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = "lowpass"; f.Q.value = q;
    f.frequency.setValueAtTime(Math.min(12000, cutoff * 2.4), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(180, cutoff), t + attack + Math.min(dur * 0.3, 0.22));
    // ออสซิลเลเตอร์หลักมีกี่ตัว → หารระดับเสียงให้ดังรวมเท่าเดิม
    // มือถือ: detune ใช้ 2 ตัว (+/−) แทน 3 ตัว — ยังกว้างเหมือนเดิมแต่ประหยัด CPU ราวหนึ่งในสี่ของเพลงทั้งเพลง
    const n = detune ? (AUDIO_LITE ? 2 : 3) : 1;
    const peak = Math.max(0.0006, vol / Math.sqrt(n));
    const rel = Math.max(0.02, release);
    // หยุดออสซิลเลเตอร์ที่ 6 time constant (หางเหลือ ~0.25% ≈ −52 dB ฟังไม่ออก) — เดิม 9 ทำให้ pad
    // ค้างโหนดเงียบๆ ไว้อีกเกือบวินาทีทุกตัว ซ้อนกันหลายชุดโดยไม่ได้เสียงเพิ่ม
    const end = t + dur + rel * 2 + 0.05;
    g.gain.setValueAtTime(0.0006, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.max(0.004, attack));
    g.gain.exponentialRampToValueAtTime(Math.max(0.0006, peak * hold), t + attack + Math.min(dur * 0.35, 0.2));
    g.gain.setTargetAtTime(0.0006, t + dur, rel / 3);
    this.reg(g, t, end); // ลงทะเบียนไว้ตัดหางตอนเปลี่ยนเพลง
    f.connect(g);
    if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); }
    else g.connect(bus);
    const mk = (mul, wave, cents, level) => {
      const o = ac.createOscillator();
      o.type = wave; o.frequency.value = Math.max(20, freq * mul);
      if (cents) o.detune.value = cents;
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * mul + slide), t + dur);
      if (level === undefined) o.connect(f);
      else { const lg = ac.createGain(); lg.gain.value = level; o.connect(lg); lg.connect(f); }
      o.start(t); o.stop(end);
    };
    if (n !== 2) mk(1, type, 0);
    if (detune) { mk(1, type, detune + Math.random() * 1.5); mk(1, type, -detune - Math.random() * 1.5); }
    if (sub) mk(0.5, "sine", 0, sub);
  },
  // เสียงสาย percussive ทั้งหมดใช้ noise buffer ก้อนเดียวที่แชร์กัน
  nz(t, dur, vol, opts = {}) {
    const ac = this.getAC();
    if (!this._nbuf || this._nbuf.sampleRate !== ac.sampleRate) {
      this._nbuf = ac.createBuffer(1, Math.ceil(ac.sampleRate), ac.sampleRate);
      const d = this._nbuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = this._nbuf;
    f.type = opts.type || "highpass"; f.frequency.value = opts.freq || 6000; f.Q.value = opts.q || 1;
    g.gain.setValueAtTime(Math.max(0.0008, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    this.reg(g, t, t + dur + 0.03);
    src.connect(f); f.connect(g);
    const bus = (this.layers && this.layers[opts.layer || "drums"]) || this.master;
    if (opts.pan) { const p = ac.createStereoPanner(); p.pan.value = opts.pan; g.connect(p); p.connect(bus); }
    else g.connect(bus);
    src.start(t); src.stop(t + dur + 0.03);
  },
  kick(t, vol) {
    const ac = this.getAC(), bus = (this.layers && this.layers.drums) || this.master;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.1);
    g.gain.setValueAtTime(Math.max(0.001, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.3);
    this.reg(g, t, t + 0.32);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + 0.32);
    this.nz(t, 0.02, vol * 0.22, { freq: 2200 }); // click บางๆ ให้มี punch
  },
  snare(t, vol) {
    this.nz(t, 0.17, vol * 0.55, { type: "bandpass", freq: 1900, q: 0.8, pan: 0.06 });
    this.tone(185, t, 0.09, "triangle", vol * 0.16, { layer: "drums", cutoff: 1300, release: 0.05 });
  },
  hat(t, vol, open) { this.nz(t, open ? 0.2 : 0.045, vol, { freq: 8200, pan: (Math.random() - 0.5) * 0.6 }); },
  shaker(t, vol) { this.nz(t, 0.07, vol * 0.7, { type: "bandpass", freq: 5200, q: 1.2, pan: (Math.random() - 0.5) * 0.9 }); },
  tom(t, vol, mul) { this.tone(200 * mul, t, 0.18, "sine", vol * 0.5, { layer: "drums", slide: -70, cutoff: 900, release: 0.08 }); },
  bell(t, freq, vol) { // ระฆังแบบ FM บางๆ (ใช้ตอนปิดลูป/แครช)
    const ac = this.getAC(), bus = (this.layers && this.layers.perc) || this.master;
    const car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    car.type = "sine"; car.frequency.value = freq;
    mod.type = "sine"; mod.frequency.value = freq * 2.4;
    mg.gain.value = freq * 1.6;
    mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(Math.max(0.0008, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.6);
    this.reg(g, t, t + 0.62);
    car.connect(g); g.connect(bus);
    car.start(t); car.stop(t + 0.62); mod.start(t); mod.stop(t + 0.62);
  },
  crash(t, vol) { this.nz(t, 0.7, vol * 0.4, { freq: 3200, pan: -0.25 }); this.bell(t, 1046, vol * 0.16); },
  setMuted(m) {
    if (this.master && !this.held) this.master.gain.setTargetAtTime(m ? 0 : 1, this.getAC().currentTime, 0.01);
  },
  // ---- เปลี่ยนเพลง: ตัดหางเสียงของเพลงเก่า ไม่ให้ล้นไปซ้อนเพลงใหม่ ----
  // โน้ตอย่าง pad/bass ข้ามสเต็ปได้ (pad ยาว ~15 สเต็ป) ถ้าปล่อยไว้จะดังทับเพลงถัดไป
  // (คนละคอร์ด คนละจังหวะ) — ทุกเสียงจึงถูกลงทะเบียนไว้เพื่อ "ตัดหาง" ได้ทีหลัง
  reg(g, start, until) { this.voices.push({ g, start, until }); },
  // t = เวลาที่เริ่มตัดหาง (null = ตอนนี้) — ไล่ gain ลงถึง 0 ในเวลา fade วิ
  // ใช้ cancelAndHoldAtTime คงค่า gain ปัจจุบันไว้ก่อนไล่ลง จึงไม่แตก/ไม่คลิก
  fadeVoices(t, fade = SONG_FADE) {
    if (!AC) return;
    const now = AC.currentTime, at = Math.max(t == null ? now : t, now);
    this.voices = this.voices.filter((v) => v.until > now); // ทิ้งรายการที่เสียงจบไปแล้ว
    for (const v of this.voices) {
      const p = v.g.gain;
      if (v.start >= at) { // เสียงที่ยังไม่เริ่ม (ค้างอยู่ในคิว) — เงียบไว้ตั้งแต่ต้นเลย
        p.cancelScheduledValues(at);
        p.setValueAtTime(0.0006, at);
      } else {
        if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at);
        else { p.cancelScheduledValues(at); p.setValueAtTime(Math.max(0.0006, p.value), at); }
        p.exponentialRampToValueAtTime(0.0006, at + fade);
      }
    }
  },
  // ---- โครงเพลง: คอร์ดของแต่ละครึ่งบาร์ (เดาจากรากเบส + โน้ตเมโลดี้ครึ่งบาร์นั้น) ----
  // โน้ตที่ห่างจากราก 3 ฮาล์ฟโทน = คอร์ดไมเนอร์, ห่าง 4 = เมเจอร์
  chordAt(s) {
    const th = this.theme;
    const half = s >= 16 ? 1 : 0;
    const root = th.roots[half * 4] ?? th.roots[0] ?? 0;
    let third = 4;
    for (let i = half * 16; i < (half + 1) * 16; i++) {
      const m = th.melody[i];
      if (m == null) continue;
      const iv = ((m - root) % 12 + 12) % 12;
      if (iv === 3) { third = 3; break; }
      if (iv === 4) third = 4;
    }
    return { root, third };
  },
  // pad: คอร์ด 3 เสียงกอดไว้ครึ่งบาร์ แผ่ซ้าย-กลาง-ขวา ให้เสียงกว้างมีมิติ
  pad(s, t) {
    const th = this.theme, chord = this.chordAt(s);
    const base = 220 * Math.pow(2, chord.root / 12);
    [0, chord.third, 7].forEach((iv, i) => {
      this.tone(base * Math.pow(2, iv / 12), t, this.stepDur * 15, i === 1 ? "sine" : "triangle", th.pad,
        { layer: "pad", attack: 0.45, hold: 0.85, release: 0.9, cutoff: 1800, detune: 8, pan: [-0.55, 0, 0.55][i] });
    });
  },
  // arp: ไล่เสียงในคอร์ดทุก 8th note — เล่นเฉพาะตอนความเข้มข้นสูง (gate ที่ gain ของ layer)
  arp(s, t) {
    const th = this.theme;
    if (!th.arp || !this.layers || this.layers.arp.gain.value < 0.02) return;
    const chord = this.chordAt(s), tones = [0, chord.third, 7, 12, 7, chord.third];
    const iv = tones[((s / 2) | 0) % tones.length];
    this.tone(220 * Math.pow(2, (chord.root + iv) / 12), t, this.stepDur * 1.5, "sine", th.arp,
      { layer: "arp", attack: 0.006, hold: 0.45, release: 0.2, cutoff: 3000, pan: ((s / 2) | 0) % 2 ? 0.3 : -0.3 });
  },
  // ---- adaptive music: ความเข้มข้น 0..1 เปิด-ปิด layer ให้เพลงโตตามสถานการณ์เกม ----
  applyIntensity() {
    if (!this.layers || !AC) return;
    const i = Math.max(0, Math.min(1, this.intensity)), now = AC.currentTime;
    const to = (name, v) => this.layers[name].gain.setTargetAtTime(v, now, 0.35);
    to("perc", Math.max(0, (i - 0.45) / 0.55)); // shaker เข้าเมื่อเริ่มตึง
    to("arp", Math.max(0, (i - 0.3) / 0.7));    // arpeggio เข้าเมื่อตึงกลางๆ
    to("pad", 0.75 + 0.25 * i);
    to("lead", 0.9 + 0.1 * i);
    to("drums", 0.95 + 0.05 * i);
    to("bass", 1);
  },
  setIntensity(v) {
    v = Math.max(0, Math.min(1, v));
    if (Math.abs(v - this.intensity) < 0.02) return; // เปลี่ยนนิดเดียว: ข้าม ไม่ต้องเขียน automation ซ้ำทุกเฟรม
    this.intensity = v; this.applyIntensity();
  },
  nudge(d) { this.setIntensity(this.intensity + d); },
  scheduleStep(s, t) {
    const th = this.theme, step = this.stepDur;
    const swing = (th.swing || 0) * step * (s % 2); // ดีเลย์โน้ตประให้มี groove
    const ts = t + swing;
    // ---- lead (melody 16th note) ----
    const m = th.melody[s];
    if (m != null) this.tone(440 * th.mul * Math.pow(2, m / 12), ts, step * 0.95, th.wave, th.melVol,
      { layer: "lead", detune: th.detune || 5, attack: 0.006, hold: 0.55, release: 0.11, cutoff: 3200, pan: (s % 16) < 8 ? -0.12 : 0.12 });
    // ---- bass ทุกจังหวะ ----
    if (s % 4 === 0) {
      const root = th.roots[(s / 4) | 0] ?? 0;
      this.tone(110 * Math.pow(2, root / 12), t, step * 3.5, th.bassWave, th.bassVol,
        { layer: "bass", attack: 0.012, hold: 0.8, release: 0.14, cutoff: 900, sub: 0.45 });
    }
    // ---- โครงเพลง: pad ต้นครึ่งบาร์ + arp เบาๆ ระหว่างนั้น ----
    if (s % 16 === 0) this.pad(s, t);
    else if (s % 2 === 0) this.arp(s, ts + this.human());
    // ---- กลอง ----
    if (th.kickEvery && s % th.kickEvery === 0) this.kick(t, th.kickVol);
    if (th.snare && s % 8 === 4) this.snare(t, th.kickVol * 0.62);
    if (th.hats && s % 4 === 2) this.hat(ts + this.human(), th.kickVol * 0.16, false);
    if (th.hats && this.layers && this.layers.perc.gain.value > 0.05 && s % 4 === 0) this.shaker(ts + this.human(), th.kickVol * 0.1);
    // ---- fill ปิดลูป (ทุกรอบที่ 2) ให้มีจุดพลิกก่อนวนใหม่ ----
    const last = th.melody.length;
    if (this.loopCount % 2 === 1) {
      if (s === last - 2) this.tom(t, th.kickVol, 1);
      else if (s === last - 1) { this.tom(t, th.kickVol, 0.8); this.tom(t + step * 0.5, th.kickVol * 0.72, 0.62); }
    } else if (s === 0 && this.loopCount > 0) {
      this.crash(t, th.kickVol * 0.55);
    }
    // ---- ค่อยๆ กลับเข้าความเข้มข้นฐานของโหมด (0.7%/สเต็ป ≈ ครึ่งทางใน ~10 วิ) ----
    this.intensity += (this.baseIntensity - this.intensity) * 0.007;
    if (s % 4 === 0) this.applyIntensity();
  },
  // โหลดเพลงปัจจุบันของเพลย์ลิสต์ (ตั้ง bpm / ความเข้มข้นฐาน / จำนวนสเต็ปก่อนข้ามเพลง)
  loadSong() {
    this.theme = this.songs[this.order[this.orderPos]];
    this.stepDur = 60 / this.theme.bpm / 4;
    this.step = 0;
    this.loopCount = 0;
    this.stepsLeft = this.theme.melody.length * SONG_LOOPS;
    this.baseIntensity = this.theme.base ?? 0.5;
    this.syncDelay();
  },
  // ตั้งเวลาดีเลย์ให้ตรงจังหวะเพลง (โน้ตเขบ็ต 3 ชั้น) — ต้องเรียกอีกครั้งหลังสร้าง graph
  syncDelay() {
    if (!this.dlyL || !this.theme) return;
    const d = (60 / this.theme.bpm) * 0.75;
    this.dlyL.delayTime.value = d;
    this.dlyR.delayTime.value = d;
  },
  // ไปเพลงถัดไปในลำดับที่สับไว้ — เล่นครบทุกเพลงแล้วสับใหม่
  // (เพลงแรกของรอบใหม่จะไม่ซ้ำกับเพลงที่เพิ่งจบ)
  advanceSong() {
    // ตัดหางเสียงเพลงเดิมที่ "ขอบเพลง" พอดี (nextTime = จังหวะแรกของเพลงใหม่) — กันเพลงซ้อนกัน
    this.fadeVoices(this.nextTime);
    this.orderPos++;
    if (this.orderPos >= this.order.length) {
      const last = this.order[this.order.length - 1];
      do { this.order = shuffle([...this.songs.keys()]); }
      while (this.order.length > 1 && this.order[0] === last);
      this.orderPos = 0;
    }
    this.loadSong();
  },
  advanceStep(play) {
    if (this.step === 0) this.loopCount++; // นับรอบลูป (ใช้เลือกจุด fill/แครช)
    if (play) this.scheduleStep(this.step, this.nextTime);
    this.nextTime += this.stepDur;
    this.step = (this.step + 1) % this.theme.melody.length;
    if (--this.stepsLeft <= 0) this.advanceSong();
  },
  start(themeName) {
    if (themeName && themeName !== this.themeName) this.stop(); // สลับโหมด: รีสตาร์ทลูปให้ใช้เพลย์ลิสต์ใหม่
    if (this.playing) return;
    this.unhold();
    if (themeName) this.themeName = themeName;
    this.songs = MUSIC_THEMES[this.themeName] || MUSIC_THEMES.meteor;
    this.order = shuffle([...this.songs.keys()]);
    this.orderPos = 0;
    this.loadSong();
    const ac = this.getAC();
    this.syncDelay(); // graph เพิ่งถูกสร้างใน getAC() — ตั้งดีเลย์ให้ตรงจังหวะเพลงแรกด้วย
    this.setIntensity(this.baseIntensity); // เริ่มที่ความเข้มข้นฐานของโหมด (adaptive จะขยับต่อตามเกม)
    if (this.trim) this.trim.gain.value = MUSIC_TRIM * (MUSIC_LEVEL[this.themeName] || 1);
    this.run(ac);
  },
  run(ac) {
    this.playing = true;
    this.nextTime = ac.currentTime + 0.1;
    this.timer = setInterval(() => {
      const now = ac.currentTime;
      // เธรดหลักค้าง (GC / เปลี่ยนหน้าจอ / เฟรมเกมหนัก) จนเลยเวลาโน้ตไปแล้ว — ข้ามสเต็ปนั้นไปเลย
      // โน้ตที่ตั้งเวลา "ย้อนหลัง" จะโผล่มากลาง envelope พร้อมกันทีละหลายตัว = เสียงแตก/คลิก
      while (this.nextTime < now) this.advanceStep(false);
      while (this.nextTime < now + MUSIC_AHEAD) this.advanceStep(true);
      // เก็บกวาดรายการเสียงที่จบไปแล้ว (ไม่ให้ voice list โตขึ้นเรื่อยๆ)
      if (this.voices.length) this.voices = this.voices.filter((v) => v.until > ac.currentTime);
    }, 30);
  },
  // พักเกม: เงียบทันที (หรี่ master ด้วย เพราะกลองกับหางดีเลย์ที่ตั้งเวลาไว้ล่วงหน้าไม่ได้อยู่ใน voices)
  // แล้ว resume() เล่นเพลงเดิมต่อจากสเต็ปที่ค้างไว้ — ถ้าออกจากเกมหรือเริ่มเกมใหม่ระหว่างพัก stop()/start() ล้างสถานะให้เอง
  held: false,
  pause() {
    if (!this.playing) return;
    this.stop();
    this.held = true;
    if (this.master) this.master.gain.setTargetAtTime(0, AC.currentTime, 0.02);
  },
  resume() {
    if (!this.held) return;
    const ac = this.getAC();
    this.unhold();
    this.run(ac);
  },
  unhold() {
    if (!this.held) return;
    this.held = false;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 1, AC.currentTime, 0.02);
  },
  stop() {
    this.unhold();
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.fadeVoices(); // เลิกเล่น/สลับโหมด: ตัดหางเสียงที่ค้างอยู่ทันที ไม่ให้ทับเพลงของโหมดถัดไป
  },
};

