"use strict";
/* ================= Zombie shooter mode (เกมยิงซอมบี้) ================= */
const zcanvas = $("zcanvas");
const zctx = zcanvas.getContext("2d");
const zoptBtns = Array.from(document.querySelectorAll(".zopt"));
// base/ramp/cap = ความเร็วซอมบี้ (px/s) เพิ่มขึ้นตามเวลาที่ผ่านไป, spawn ลดลงตามจำนวนที่ยิงได้
// ต.ค. 2026: ลดความเร็ววิ่ง ~30% ทุกระดับ (base/ramp/cap ปรับตามสัดส่วน) ให้เล่นได้นานขึ้น
const ZDIFF = {
  easy:   { base: 17, ramp: 0.2,  cap: 78,  spawn0: 3.5, spawnDecay: 0.03,  spawnMin: 1.8 },
  medium: { base: 25, ramp: 0.4,  cap: 112, spawn0: 2.9, spawnDecay: 0.04,  spawnMin: 1.3 },
  hard:   { base: 35, ramp: 0.75, cap: 160, spawn0: 2.4, spawnDecay: 0.055, spawnMin: 0.9 },
};
// อาวุธ 17 ชนิด เรียงจากเบาสุด (ธนู) ไปแรงสุด (บาซูก้า) — ยิงครบทุก Z_WEAPON_KILLS ตัวได้กระบอกถัดไป
// style = หน้าตากระสุน: arrow/tracer/pellets/flame/beam/bolt/lob/shell/ball/rocket, hit + vol = เสียงตอนโดนตัว, boom = ขนาดระเบิด (ไม่มี = ไม่ระเบิด)
// push = ระยะที่ซอมบี้กระเด็นไปอีก (แรงขึ้นตามปืน), mz = แสงปากกระบอก [สีนอก, สีใน, ขนาด] (null = ไม่มี), smoke: false = ไม่มีควันปากกระบอก
const Z_WEAPON_KILLS = 4;
const Z_MZ = ["#ff9a2e", "#fff3b0", 0.8];
const ZWEAPONS = [
  { id: "bow",      name: "ธนู",             fire: () => sfx.bowShot(),  miss: () => sfx.bowMiss(), burst: 1, color: "#d4a86a", style: "arrow",   hit: "arrow",  vol: 0.55, push: 0,   shake: 0.10, flash: 0.05, mz: null, smoke: false },
  { id: "airgun",   name: "ปืนอัดลม",        fire: () => sfx.airgun(),   miss: () => sfx.bowMiss(), burst: 1, color: "#e8b070", style: "tracer",  hit: "arrow",  vol: 0.5,  push: 4,   shake: 0.10, flash: 0.05, mz: null },
  { id: "pistol",   name: "ปืนสั้น",          fire: () => sfx.pistol(),   miss: () => sfx.click1(),  burst: 1, color: "#ffe66b", style: "tracer",  hit: "bullet", vol: 0.55, push: 10,  shake: 0.18, flash: 0.07, mz: Z_MZ },
  { id: "revolver", name: "ปืนลูกโม่",        fire: () => sfx.revolver(), miss: () => sfx.click1(),  burst: 1, color: "#ffe08a", style: "tracer",  hit: "bullet", vol: 0.6,  push: 18,  shake: 0.22, flash: 0.08, mz: ["#ff9a2e", "#fff3b0", 0.95] },
  { id: "smg",      name: "ปืนกลมือ",        fire: () => sfx.smg(),      miss: () => sfx.click3(),  burst: 3, color: "#ffd76a", style: "tracer",  hit: "bullet", vol: 0.55, push: 22,  shake: 0.22, flash: 0.06, mz: Z_MZ },
  { id: "tommy",    name: "ปืนกลทอมมี่",      fire: () => sfx.tommy(),    miss: () => sfx.click3(),  burst: 4, color: "#ffc85a", style: "tracer",  hit: "bullet", vol: 0.55, push: 28,  shake: 0.24, flash: 0.06, mz: ["#ff9a2e", "#fff3b0", 0.9] },
  { id: "shotgun",  name: "ปืนลูกซอง",       fire: () => sfx.shotgun(),  miss: () => sfx.click1(),  burst: 1, color: "#ffb04a", style: "pellets", hit: "heavy",  vol: 0.6,  push: 44,  shake: 0.32, flash: 0.09, mz: ["#ff8a22", "#fff3b0", 1.15] },
  { id: "rifle",    name: "ปืนไรเฟิลจู่โจม",   fire: () => sfx.rifle(),    miss: () => sfx.click3(),  burst: 3, color: "#ffd24a", style: "tracer",  hit: "bullet", vol: 0.6,  push: 40,  shake: 0.28, flash: 0.07, mz: ["#ff9a2e", "#fff3b0", 0.95] },
  { id: "hmg",      name: "ปืนกลหนัก",       fire: () => sfx.hmg(),      miss: () => sfx.click3(),  burst: 3, color: "#ffaa3a", style: "tracer",  hit: "bullet", vol: 0.6,  push: 48,  shake: 0.30, flash: 0.08, mz: ["#ff9a2e", "#fff3b0", 1] },
  { id: "sniper",   name: "สไนเปอร์ไรเฟิล",  fire: () => sfx.sniper(),   miss: () => sfx.click1(),  burst: 1, color: "#ff6a3a", style: "tracer",  hit: "heavy",  vol: 0.7,  push: 62,  shake: 0.36, flash: 0.10, mz: ["#ff9a2e", "#fff3b0", 1.05] },
  { id: "flamer",   name: "ปืนพ่นไฟ",        fire: () => sfx.flamer(),   miss: () => sfx.click1(),  burst: 1, color: "#ff8a2a", style: "flame",   hit: "bullet", vol: 0.4,  push: 40,  shake: 0.20, flash: 0.05, mz: null, smoke: false },
  { id: "laser",    name: "ปืนเลเซอร์",       fire: () => sfx.laser(),    miss: () => sfx.click1(),  burst: 1, color: "#35e6ff", style: "beam",    hit: "bullet", vol: 0.5,  push: 52,  shake: 0.22, flash: 0.12, mz: ["#1fa8ff", "#e6fdff", 0.9], smoke: false },
  { id: "tesla",    name: "ปืนสายฟ้า",        fire: () => sfx.tesla(),    miss: () => sfx.click3(),  burst: 1, color: "#b48aff", style: "bolt",    hit: "bullet", vol: 0.55, push: 60,  shake: 0.32, flash: 0.14, mz: ["#8a5aff", "#f3ecff", 1], smoke: false },
  { id: "grenade",  name: "ระเบิดมือ",       fire: () => sfx.grenade(),  miss: () => sfx.bowMiss(), burst: 1, color: "#3a3a3a", style: "lob",     hit: "heavy",  vol: 0.7,  push: 66,  shake: 0.42, flash: 0.12, mz: null, smoke: false, boom: 0.9 },
  { id: "launcher", name: "ปืนยิงลูกระเบิด",  fire: () => sfx.launcher(), miss: () => sfx.click1(),  burst: 1, color: "#6d8a3a", style: "shell",   hit: "heavy",  vol: 0.7,  push: 78,  shake: 0.45, flash: 0.10, mz: ["#ff9a2e", "#fff3b0", 1.1], boom: 1.05 },
  { id: "cannon",   name: "ปืนใหญ่มือถือ",    fire: () => sfx.cannon(),   miss: () => sfx.click1(),  burst: 1, color: "#2a2c38", style: "ball",    hit: "heavy",  vol: 0.7,  push: 94,  shake: 0.50, flash: 0.14, mz: ["#ff8a22", "#fff3b0", 1.45], boom: 1.2 },
  { id: "bazooka",  name: "บาซูก้า",         fire: () => sfx.bazooka(),  miss: () => sfx.click1(),  burst: 1, color: "#ff4a2a", style: "rocket",  hit: "heavy",  vol: 0.7,  push: 120, shake: 0.60, flash: 0.15, mz: ["#ff9a2e", "#fff3b0", 1.15], boom: 1.5 },
];
const zWeapon = () => {
  if (!zb) return ZWEAPONS[0];
  return ZWEAPONS[Math.min(ZWEAPONS.length - 1, Math.floor(zb.kills / Z_WEAPON_KILLS))];
};
let ZW = 0, ZH = 0;
// แคช offsetTop ไว้ (ล้างตอน zresize) — เดิมอ่านสดหลายครั้งต่อเฟรม หลัง HUD เขียน DOM
// ทุกเฟรม จึงบังคับ layout ทั้งหน้าแบบ synchronous ทุกเฟรม (เกมอุกกาบาตไม่มีปัญหานี้
// เพราะ updateHUD ไม่ได้ถูกเรียกทุกเฟรม) ถ้าจอยังซ่อนอยู่ offsetTop = 0 → ใช้ค่าสำรอง ไม่แคช
let zGyCache = 0;
const zGroundY = () => {
  if (zGyCache) return zGyCache;
  const top = $("zombieBar").offsetTop;
  if (!top) return ZH - 90 - 28;
  return (zGyCache = top - 28);
};

/* ================= ภาพทั้งหมดปั้นด้วย Blender (ธ.ค. 2026) =================
   โมเดล 3D แนวการ์ตูนถูกเรนเดอร์เป็นสไปรต์ไว้ก่อน (tools/zombie_sprites/: zchars.py ซอมบี้ 10 แบบ,
   zhero.py ตำรวจ + อาวุธ 17 แบบ + รถกระบะ, zscene.py ฉาก 8 ย่าน, pack_sprites.py รวมเป็น WebP)
   ข้อมูลเฟรมอยู่ใน ZOMBIE_ART (data/zombie_sprites.js) → ต่อเฟรมเกมมีแต่ drawImage
   หน่วยของเกม: 100 หน่วย = 1 เมตรในโมเดล, เท้าอยู่ที่ y = 0 */
const ZA = typeof ZOMBIE_ART === "undefined" ? null : ZOMBIE_ART;
const Z_BED = 30;              // พื้นกระบะสูงจากถนน (หน่วยเกม) — ตำรวจยืนบนนี้
const Z_WHEELS = [-162, -34];  // ตำแหน่งล้อเทียบกับตำรวจ, รัศมี 18.5
const Z_LOSE = 1.6;            // วินาทีที่ตำรวจตกใจ-นั่งมึนก่อนขึ้นหน้าจบเกม
const Z_DIE = 0.85, Z_FADE = 0.3;   // ท่าล้มของซอมบี้ แล้วสลายเป็นควัน
const Z_FIRE = { bow: 0.5, airgun: 0.36, pistol: 0.3, revolver: 0.38, smg: 0.34, tommy: 0.4, shotgun: 0.5, rifle: 0.36, hmg: 0.38, sniper: 0.45,
  flamer: 0.6, laser: 0.36, tesla: 0.46, grenade: 0.55, launcher: 0.5, cannon: 0.66, bazooka: 0.6 };
const Z_PLACE_KILLS = 15;      // ยิงครบทุกกี่ตัวรถจะขับเข้าย่านใหม่
// ภาพทั้งเกมคลายแล้ว ~200 MB → ถือไว้เฉพาะที่ใช้ตอนนี้กับที่กำลังจะใช้ (zNeed/zArtStep)
const Z_AHEAD = 8;             // เหลืออีกกี่ตัวจะเข้าย่านใหม่ → เริ่มโหลดฉากและซอมบี้ของย่านนั้น
const Z_GUNS_AHEAD = 1;        // โหลดปืนล่วงหน้ากี่กระบอก (= 4 ตัวก่อนได้ใช้)
const Z_CAST = 5, Z_CAST_STEP = 3;   // ย่านละ 5 แบบ, ย่านถัดไปเปลี่ยนหน้าใหม่ 3 แบบ → ครบ 10 แบบใน 3 ย่าน
const Z_PLACES = ["town", "city", "park", "harbor", "school", "snow", "funfair", "farm"];
// ลำดับย่านสุ่มใหม่ทุกเกม (ย่านแรกไม่ซ้ำกับเกมก่อน) — สุ่มไว้ตั้งแต่เปิดหน้าตั้งค่า จะได้โหลดภาพของย่านแรก ๆ รอไว้
// ลำดับซอมบี้ (zRing) ก็สุ่มใหม่ทุกเกมเช่นกัน
let zOrder = [], zRing = [], zOrderFresh = false;
function zNewOrder() {
  const last = zOrder[0], have = Z_PLACES.filter((id) => !ZA || ZA.places[id]);
  zOrder = shuffle([...have]);
  if (zOrder[0] === last && zOrder.length > 1) zOrder.push(zOrder.shift());
  zRing = ZA ? shuffle(Object.keys(ZA.zombies)) : [];
  zOrderFresh = true;
}
const zCast = (ring, leg) => ring.slice(0, Z_CAST).map((_, i) => ring[(leg * Z_CAST_STEP + i) % ring.length]);

// ขนาดตัวละคร/ฉากตามจอ: เดิมตัวละครสูง 110 px เท่ากันทุกจอ บนแท็บเล็ตจึงเล็กมาก
let zU = 1, zB = 1;
const Z_TOPS = ZA ? Object.values(ZA.zombies).map((a) => a.top) : [112];
const Z_TALL = Math.max(...Z_TOPS) * 1.08, Z_SHORT = Math.min(...Z_TOPS) * 0.9;   // สูงสุด/ต่ำสุดรวมสุ่มขนาด (scale)
function zFitScale() {
  const gy = zGroundY();
  zU = Math.max(0.7, Math.min(0.75 + ZW / 1000, gy / 222, 1.65));
  // เหลือที่ให้กล่องคำ (zPlaceToast) เหนือบับเบิล ถ้าไม่ต้องย่อตัวละครจนเล็กกว่า 1
  const room = (gy - 24 - ($("zTimer").getBoundingClientRect().bottom + 6) - 52) / (Z_TALL + 54);
  if (room >= 1) zU = Math.min(zU, room);
  zB = Math.max(zU * 0.8, Math.min(gy / 500, 2));
}
const zPoliceX = () => Math.max(70, ZW * 0.14);
const zHitX = () => zPoliceX() + 60 * zU;     // ซอมบี้มาถึงท้ายรถ = จบเกม
// จุดเกิดนอกจอ: ระยะเดินเท่าเดิมเสมอ (ZW + 40 → policeX + 52) ความยากจึงไม่เปลี่ยนตามขนาดตัวละคร
const zSpawnX = () => zHitX() + ZW - 12 - zPoliceX();
const zTruckBob = () => (Math.sin(zb.scroll * 0.16) * 0.9 + Math.sin(zb.scroll * 0.057) * 0.7) * zU;
const zGunTip = () => {
  const p = ZA && ZA.police[zGunShown()];
  const t = p ? p.tip : [50, 60];
  return { x: zPoliceX() + t[0] * zU, y: zGroundY() - (Z_BED + t[1]) * zU };
};

/* ---- โหลดภาพ (crImg ใน 03-helpers.js) ----
   zNeed() เป็นที่เดียวที่บอกว่ายิงไปแล้ว kills ตัวต้องมีภาพอะไรบ้าง: หน้าโหลดเช็กตามนี้ (kills = 0),
   ระหว่างเล่น zArtStep() โหลดของที่กำลังจะใช้ แล้วทิ้งของที่เลิกใช้. เน็ตหลุดกลางเกม = ใช้ของเดิมต่อ ไม่ทิ้งอะไร */
const Z_BOOM = ["sprites/bomb/fire-a.webp", "sprites/bomb/fire-b.webp", "sprites/bomb/smoke.webp"];
const zGunIcon = (id) => `icons/ui/weapon-${id}.webp`;
const zPlaceSrcs = (id) => [ZA.places[id].near[0], ZA.places[id].far[0]];
const zReady = (...srcs) => srcs.every((s) => crImgs[s] && crImgs[s].ok);
// ภาพที่ผลัดกันใช้ (รถ/เมฆ/ดวงจันทร์ใน kit, ท่าแพ้ และไฟระเบิด อยู่ตลอดเกม) — อยู่ใน crSheets จึงทิ้งแล้วคืนหน่วยความจำจริง
const Z_SHEETS = ZA ? [...Object.values(ZA.zombies), ...Object.values(ZA.police).filter((s) => s !== ZA.police.lose)].map((s) => s.src)
  .concat(Object.keys(ZA.places).flatMap(zPlaceSrcs)) : [];
if (ZA) [...Z_SHEETS, ZA.police.lose.src].forEach((s) => crSheets.add(s));
function zNeed(kills, order, ring) {
  const leg = Math.floor(kills / Z_PLACE_KILLS), gun = Math.min(ZWEAPONS.length - 1, Math.floor(kills / Z_WEAPON_KILLS));
  const legs = kills % Z_PLACE_KILLS >= Z_PLACE_KILLS - Z_AHEAD ? [leg, leg + 1] : [leg];
  return {
    guns: ZWEAPONS.slice(gun, gun + 1 + Z_GUNS_AHEAD).map((w) => w.id),
    places: legs.map((n) => order[n % order.length]),
    zombies: [...new Set(legs.flatMap((n) => zCast(ring, n)))],
  };
}
function zArtStep() {
  if (!ZA) return;
  const n = zb ? zNeed(zb.kills, zb.order, zb.ring) : zNeed(0, zOrder, zRing);
  const srcs = [...n.guns.flatMap((id) => [ZA.police[id].src, zGunIcon(id)]), ...n.places.flatMap(zPlaceSrcs), ...n.zombies.map((id) => ZA.zombies[id].src)];
  if (!zb) srcs.forEach((s) => crImg(s));
  else if (!zReady(...srcs)) {                      // ระหว่างเล่น: โหลดทีละใบ ไม่ให้ส่งภาพใหญ่เข้า GPU พร้อมกัน; ยังไม่ครบ = เก็บของเดิมไว้แทนก่อน
    if (srcs.every((s) => !crImgs[s] || crImgs[s].ok)) crImg(srcs.find((s) => !crImgs[s]));
    return;
  }
  const keep = new Set(srcs);
  if (zb) {
    for (const z of zb.zombies) if (z.art) keep.add(z.art.src);
    keep.add(ZA.police[zb.weaponId].src).add(ZA.police[zb.gunShown].src);
    for (const id of [zb.place, zb.placeFade && zb.placePrev]) if (id) zPlaceSrcs(id).forEach((s) => keep.add(s));
  }
  for (const s of Z_SHEETS) if (!keep.has(s)) crDrop(s);
}
function zLoadArt() {
  if (!ZA) return;
  if (!zOrderFresh) zNewOrder();
  crImg(ZA.kit.src);
  crImg(ZA.police.lose.src);
  Z_BOOM.forEach((s) => crImg(s));
  zArtStep();
}
// ปืนที่วาดในมือตำรวจ: ภาพปืนใหม่ยังไม่มา (เน็ตช้า) → ถือกระบอกเดิมไปก่อน
function zGunShown() {
  if (ZA && zReady(ZA.police[zb.weaponId].src)) zb.gunShown = zb.weaponId;
  return zb.gunShown;
}
// ของที่หน้าโหลด (crLoadGame) ต้องเช็กให้ครบก่อนเริ่ม: ซอมบี้ของย่านแรก ปืนชุดแรก (+ รูปบนแถบคะแนน) ท่าแพ้ รถ ฉากแรก ระเบิด เสียง
function zLoadItems() {
  const sound = { name: "เสียงปืนและเสียงกระสุนโดนตัว", fx: [...Object.keys(HIT_SOUND), "jet", "boom"] };
  if (!ZA) return [sound];
  const names = { office: "ซอมบี้พนักงานออฟฟิศ", jiangshi: "ซอมบี้เจียงซือ", student: "ซอมบี้นักเรียน", chef: "ซอมบี้เชฟ", worker: "ซอมบี้ช่าง",
    doctor: "ซอมบี้หมอ", farmer: "ซอมบี้ชาวนา", opera: "ซอมบี้นักแสดงงิ้ว", kungfu: "ซอมบี้นักกังฟู", granny: "ซอมบี้คุณยาย" };
  const places = { town: "ฉากย่านร้านค้า", city: "ฉากในเมือง", park: "ฉากสวนสาธารณะ", harbor: "ฉากท่าเรือ", school: "ฉากโรงเรียน", snow: "ฉากหมู่บ้านหิมะ", funfair: "ฉากสวนสนุก", farm: "ฉากหมู่บ้านชาวนา" };
  const need = zNeed(0, zOrder, zRing);
  const kit = ZA.kit, sheet = (s) => [s.src, ...crSheetSize(s.f)], strip = (s) => [s[0], s[1] + s[2], s[3]];
  return [
    ...need.zombies.map((id) => {
      const s = ZA.zombies[id];
      return { name: names[id], srcs: [sheet(s)], draw: (c, n) => crLoadPic(c, n, s.src, s.f[0]) };
    }),
    ...need.guns.map((id) => {
      const s = ZA.police[id];
      return { name: "ตำรวจถือ" + ZWEAPONS.find((w) => w.id === id).name, srcs: [sheet(s), [zGunIcon(id), 1, 1]], draw: (c, n) => crLoadPic(c, n, s.src, s.f[0]) };
    }),
    { name: "ตำรวจตอนแพ้", srcs: [sheet(ZA.police.lose)], draw: (c, n) => crLoadPic(c, n, ZA.police.lose.src, ZA.police.lose.f[ZA.police.lose.f.length - 1]) },
    { name: "รถกระบะตำรวจ", srcs: [[kit.src, ...crSheetSize(Object.values(kit.items))]], draw(c, n) {
      const u = n * 0.94 / 236, x = n * 0.03 + 194.5 * u, y = n * 0.8;          // กระบะกว้าง 236 หน่วย ท้ายซ้ายอยู่ที่ -194.5
      zKit(c, "truck_back", x, y, u); zKit(c, "truck_front", x, y, u);
      for (const w of Z_WHEELS) zKit(c, "wheel", x + w * u, y - 13.4 * u, u);
    } },
    ...need.places.map((id) => {
      const { near, far } = ZA.places[id];
      return { name: places[id], srcs: [strip(near), strip(far)], draw(c, n) {
        crLoadPic(c, n, far[0], [0, 0, far[3], far[3]], true);
        crLoadPic(c, n, near[0], [0, 0, near[3], near[3]], true);
      } };
    }),
    { name: "ไฟและควันระเบิด", srcs: Z_BOOM.map((s) => [s, 1, 1]), draw: (c, n) => { crLoadPic(c, n, Z_BOOM[2]); crLoadPic(c, n, Z_BOOM[0]); } },
    sound,
  ];
}

/* ---- ความละเอียดที่ใช้วาด (ต.ค. 2026 รอบ 4: APK ยังกระตุกทั้งมือถือและแท็บเล็ต) ----
   เกมนี้ติดที่ fill-rate ของ GPU มือถือ: ต้นทุนสเกลตามจำนวนพิกเซลของ canvas — ใช้
   makeRenderQuality() ที่ใช้ร่วมกับเกมอุกกาบาต (03-helpers.js: DPR ≤ 1.5 + งบพิกเซลรวม
   + ลดคุณภาพเองถ้าเครื่องวาดไม่ทัน จำไว้ใน cr_zombie_quality) */
const zRQ = makeRenderQuality("cr_zombie_quality", () => zresize());
let zScale = 1;
function zresize() {
  ZW = window.innerWidth; ZH = window.innerHeight;
  zScale = zRQ.scale(ZW, ZH);
  zcanvas.width = Math.floor(ZW * zScale);
  zcanvas.height = Math.floor(ZH * zScale);
  zcanvas.style.width = ZW + "px";
  zcanvas.style.height = ZH + "px";
  zctx.setTransform(zScale, 0, 0, zScale, 0, 0);
  zGyCache = 0;
  zFitScale();
  zSkyLayers = {};
  if (zb) for (const z of zb.zombies) z.bubble = makeZombieBubbleSprite(zFirst(z.word[0]), !!gw && gw.target === z);
}
window.addEventListener("resize", () => zresize());
window.addEventListener("orientationchange", () => setTimeout(zresize, 200));
window.addEventListener("resize", () => { if (matching) applyMatchLayout(); });
window.addEventListener("orientationchange", () => { if (matching) setTimeout(applyMatchLayout, 200); });

/* ---- ท้องฟ้า: ไล่สี + ดาว + ดวงจันทร์ + แสงฟุ้ง อบเป็นภาพเดียวต่อย่าน (สร้างตอนใช้ครั้งแรกหลัง resize) ----
   ห้ามย้ายกลับไปวาดในลูปต่อเฟรม และห้ามเพิ่มภาพเต็มจอชั้นใหม่ (เอา vignette/scanline CRT ออกแล้ว) */
let zSkyLayers = {};
const zGlowSprite = softSprite("255,215,106", 128);   // แสงปากกระบอก/ไฟอัปเกรดอาวุธ
const zRedSprite = softSprite("255,60,60", 64), zBlueSprite = softSprite("70,150,255", 64);   // ไฟไซเรน
function zSky(id) {
  const kit = ZA && crImgs[ZA.kit.src];
  const key = id + (kit && kit.ok ? "+" : "");
  if (zSkyLayers[key]) return zSkyLayers[key];
  const gy = zGroundY(), L = makeLayer(ZW, gy, zScale), c = L.c, r = seededRng(7);
  const cols = ZA ? ZA.places[id].sky : ["#0a0f3a", "#2b2178", "#8a48b8"];
  const g = c.createLinearGradient(0, 0, 0, gy);
  g.addColorStop(0, cols[0]); g.addColorStop(0.5, cols[1]); g.addColorStop(1, cols[2]);
  c.fillStyle = g; c.fillRect(0, 0, ZW, gy);
  const n = Math.round(ZW * gy / 5200);
  for (let i = 0; i < n; i++) {
    const y = r() * r() * gy * 0.8, s = 0.5 + r() * 1.3;
    c.globalAlpha = (0.25 + r() * 0.7) * (1 - y / gy);
    c.fillStyle = r() < 0.25 ? "#ffe6b8" : "#f2f4ff";
    c.beginPath(); c.arc(r() * ZW, y, s, 0, 6.28); c.fill();
  }
  c.globalAlpha = 1;
  // ดวงจันทร์: ขวาบน ใต้แถวปุ่ม
  const R = Math.min(ZW * 0.15, gy * 0.17, 92), mx = ZW * 0.76, my = Math.max(R * 1.25, Math.min(gy * 0.30, 70 + R * 1.5));
  const halo = softSprite("255,226,160", 128);
  c.globalAlpha = 0.5; c.drawImage(halo, mx - R * 2.9, my - R * 2.9, R * 5.8, R * 5.8);
  c.globalAlpha = 1;
  if (kit && kit.ok) zKit(c, "moon", mx, my, R / 100);
  // เก็บไว้แค่ย่านปัจจุบันกับย่านก่อนหน้า (ภาพเต็มจอ ใบละหลาย MB)
  zSkyLayers = Object.fromEntries(Object.entries(zSkyLayers).filter(([k]) => k !== id && zb && [zb.place, zb.placePrev].includes(k.replace("+", ""))));
  return (zSkyLayers[key] = L);
}

/* ---- ตัวช่วยวาดสไปรต์ ---- */
// เฟรม f = [x, y, w, h, ox, oy] ในชีต; วาดให้เท้าอยู่ที่ (x, y) ขนาด s (1 = 100 px ต่อเมตร)
function zFrame(c, img, f, x, y, s) {
  const k = s * 100 / ZA.ppm;
  c.drawImage(img, f[0], f[1], f[2], f[3], x + f[4] * k, y + f[5] * k, f[2] * k, f[3] * k);
}
// ชิ้นส่วนจาก kit.webp วางจุดอ้างอิงที่ (x, y); rot = หมุนรอบจุดนั้น
function zKit(c, name, x, y, s, rot = 0) {
  const sheet = crImgs[ZA.kit.src], f = ZA.kit.items[name];
  if (!sheet || !sheet.ok || !f) return;
  const k = s / f[6];
  if (!rot) { c.drawImage(sheet.img, f[0], f[1], f[2], f[3], x + f[4] * k, y + f[5] * k, f[2] * k, f[3] * k); return; }
  c.save(); c.translate(x, y); c.rotate(rot);
  c.drawImage(sheet.img, f[0], f[1], f[2], f[3], f[4] * k, f[5] * k, f[2] * k, f[3] * k);
  c.restore();
}

zresize();

// sprite บับเบิลคำจีนเหนือหัวซอมบี้ (ข้อความคงที่ตลอดชีวิตของตัวนี้) — pre-render ตอน spawn
// แทน shadowBlur + fillText + strokeText ทุกเฟรม (แนวเดียวกับ makeMeteorLabelSprite)
// aim = ตัวที่กำลังเขียนคำอยู่ (โหมดเขียนคำ) → บับเบิลสีเหลืองขอบส้ม
function makeZombieBubbleSprite(text, aim = false) {
  const u = Math.max(1, zU * 0.92), dpr = zScale;
  const fs = (text.length > 3 ? 22 : text.length > 2 ? 27 : 34) * u;
  const font = `700 ${fs}px "Noto Sans SC", sans-serif`;
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = font;
  const tw = probe.measureText(text).width, bw = tw + 26 * u, bh = fs + 16 * u;
  const pad = 9; // เผื่อเงาเบลอ
  const tail = 9 * u;
  const w = Math.ceil(bw + pad * 2), h = Math.ceil(bh + tail + pad * 2);
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * dpr);
  cv.height = Math.ceil(h * dpr);
  const c2 = cv.getContext("2d");
  c2.scale(dpr, dpr);
  c2.translate(w / 2, pad);
  const r = 15 * u;
  const shape = () => {
    c2.beginPath();
    c2.moveTo(-bw / 2 + r, 0);
    c2.arcTo(bw / 2, 0, bw / 2, bh, r); c2.arcTo(bw / 2, bh, -bw / 2, bh, r);
    c2.lineTo(8 * u, bh); c2.lineTo(0, bh + tail); c2.lineTo(-8 * u, bh);
    c2.arcTo(-bw / 2, bh, -bw / 2, 0, r); c2.arcTo(-bw / 2, 0, bw / 2, 0, r);
    c2.closePath();
  };
  c2.shadowColor = "rgba(8,6,30,0.45)"; c2.shadowBlur = 6; c2.shadowOffsetY = 2;
  c2.fillStyle = aim ? "#ffe873" : "#ffffff"; shape(); c2.fill();
  c2.shadowColor = "transparent"; c2.shadowBlur = 0; c2.shadowOffsetY = 0;
  c2.lineWidth = (aim ? 4.6 : 2.6) * u; c2.lineJoin = "round"; c2.strokeStyle = aim ? "#ff6a1f" : "#2a2358"; shape(); c2.stroke();
  c2.font = font;
  c2.fillStyle = "#17132e"; c2.textAlign = "center"; c2.textBaseline = "middle";
  c2.fillText(text, 0, bh / 2 + 1);
  // ay = ปลายหางบับเบิล (จุดที่ชี้หัวซอมบี้)
  return { cv, w, h, ay: pad + bh + tail };
}
// มุมซ้ายบนของบับเบิล (ใช้ทั้งตอนวาดและตอนแตะ)
function zBubblePos(z) {
  const top = (z.art ? z.art.top : 112) * z.scale * zU;
  return { x: z.x - z.bubble.w / 2, y: zGroundY() - top - 5 - z.bubble.ay + Math.sin(z.phase) * 2.5 };
}

// กล่องคำตอนตอบถูก (#ztoast): อยู่ใต้แถวนาฬิกา เหนือบับเบิลของซอมบี้ตัวสูงที่สุดเสมอ จึงไม่ทับคำบนหัวซอมบี้
// ที่ไม่พอ → ย่อตัวหนังสือ, แถวเดียวกับกล่องคะแนน → ขยับไปอยู่ในช่องว่างทางขวาของกล่อง
// ย่อสุดแล้วยังไม่พอ (มือถือแนวนอน บับเบิลสูงถึงขอบจอ) → ลงมาอยู่บนถนนระดับเท้า ต่ำกว่าบับเบิล
const Z_TOAST_MIN = 14;
function zPlaceToast() {
  const t = $("ztoast"), box = $("zombie").getBoundingClientRect();
  const rect = (el) => { const b = el.getBoundingClientRect(); return { r: b.right - box.left, b: b.bottom - box.top }; };
  const hud = rect($("zombie").querySelector(".hud-top"));
  const fit = (l, r, room) => {
    t.style.maxWidth = r - l + "px";
    t.style.fontSize = "";
    let fs = parseFloat(getComputedStyle(t).fontSize);
    while (t.offsetHeight > room && fs > Z_TOAST_MIN) t.style.fontSize = (fs = Math.max(Z_TOAST_MIN, fs * 0.9)) + "px";
    const half = t.offsetWidth / 2;
    t.style.left = Math.max(l + half, Math.min(r - half, ZW / 2)) + "px";   // กลางจอถ้าไม่ชนกล่องคะแนน
    return t.offsetHeight <= room;
  };
  const gy = zGroundY();
  const limit = gy - Z_TALL * zU - 59 * Math.max(1, zU * 0.92) - 24;         // ขอบบนของบับเบิลที่สูงที่สุด (ดู makeZombieBubbleSprite)
  let top = Math.max(rect($("zTimer")).b, rect($("zMuteBtn")).b) + 6;
  if (!fit(top < hud.b + 4 ? hud.r + 8 : 8, ZW - 8, limit - top)) {
    const floor = $("zombieBar").getBoundingClientRect().top - box.top - 6;
    fit(8, ZW - 8, floor - (gy - Z_SHORT * zU) - 8);
    top = floor - t.offsetHeight;
  }
  t.style.top = top + "px";
}

const zombieBestKey = (level = currentLevel) => `cr_best_${catPrefix()}${level}_zombie_${difficulty}_${zDuration}${gwKey("zombie")}`;
function zSpeed() {
  const d = ZDIFF[difficulty];
  return Math.min(d.base + zb.elapsed * d.ramp, d.cap) * Math.max(0.7, ZW / 800);
}
function zSpawnInterval() {
  const d = ZDIFF[difficulty];
  return Math.max(d.spawnMin, d.spawn0 - zb.kills * d.spawnDecay);
}
const zAlive = () => zb.zombies.filter((z) => !z.dead && !z.hit);   // ยังต้องตอบ (ตอบถูกแล้ว = hit รอกระสุน)
const zWalking = () => zb.zombies.filter((z) => !z.dead);            // ยังเดินอยู่ รวมตัวที่กระสุนกำลังบินไปหา
const zFirst = (s) => s.split(/[｜|]/)[0].trim();

function startZombieGame(level) {
  currentLevel = level;
  lastStarter = () => startZombieGame(level);
  if (!zOrderFresh) zNewOrder();                    // ใช้แล้วใน zBegin — กดกลับจากหน้าโหลดแล้วเข้าใหม่ได้ชุดเดิมที่โหลดค้างไว้
  zArtStep();
  const items = zLoadItems();
  if (gwOn("zombie")) { gwPrepare(level); items.push(gwLoadItem()); }
  crLoadGame("zombie", items, () => zBegin(level));
}
function zBegin(level) {
  currentLevel = level;
  pool = getVocabPool(level);
  if (!pool.length) pool = getVocabPool("1");
  zOrderFresh = false;
  zb = {
    score: 0, kills: 0, combo: 0, elapsed: 0, timeLeft: zDuration,
    spawnTimer: 0, nextSpawn: 1.0, stunUntil: 0,
    zombies: [], bullets: [], particles: [], floaters: [], options: [],
    scroll: 0, sky: 0, clock: 0, fireT: -1, flash: 0, shake: 0,
    order: [...zOrder], ring: [...zRing], artT: 0, place: zOrder[0], placePrev: null, placeFade: 0,
    paused: false, ending: false, endTimer: 0, lastTime: performance.now(),
    weaponId: "bow", gunShown: "bow", upgradeFlash: 0, done: new Set(),
  };
  gwStart("zombie", zWriteApi);
  switchScreen($("zombie"));
  // resize หลังจอแสดงแล้ว เพื่อให้ zGroundY อ่าน offsetTop จริงของ #zombieBar (ไม่ใช่ค่าสำรอง)
  // และ gradient พื้นหลังที่แคชไว้ตรงกับเส้นพื้นจริง
  zresize();
  zRQ.reset();
  $("zPauseOverlay").classList.remove("show");
  zHudCache = {};
  updateZombieHUD();
  if (!gw) { refreshZOptions(); renderZOptions(); }
  stopSpeech();
  music.start("zombie");
  requestAnimationFrame(zloop);
}

// HUD ถูกเรียกทุกเฟรมจาก zUpdate — เขียน DOM เฉพาะเมื่อค่าเปลี่ยนจริง
// (เดิมเขียน textContent 5 จุดทุกเฟรม → style/layout/repaint ของ HUD ที่มี backdrop-filter ทุกเฟรม)
let zHudCache = {};
function zSetText(id, text) {
  if (zHudCache[id] === text) return;
  zHudCache[id] = text;
  const el = $(id);
  if (el) el.textContent = text;
}
function updateZombieHUD() {
  zSetText("zScore", String(zb.score));
  zSetText("zKills", String(zb.kills));
  // show current weapon
  const wp = zWeapon();
  if (zHudCache.weapon !== wp.id) { zHudCache.weapon = wp.id; $("zWeaponIc").dataset.w = wp.id; }
  zSetText("zWeapon", wp.name);
  // ไม่จำกัดเวลา → แสดงเวลาที่เล่นไปแล้วแทนการนับถอยหลัง
  const t = zDuration ? Math.max(0, Math.ceil(zb.timeLeft)) : Math.floor(zb.elapsed);
  const timerIc = zDuration ? "clock" : "infinity";
  if (zHudCache.timerIc !== timerIc) { zHudCache.timerIc = timerIc; $("zTimerIc").dataset.ic = timerIc; }
  zSetText("zTimerTxt", `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`);
  const urgent = !!zDuration && t <= 10;
  if (zHudCache.urgent !== urgent) { zHudCache.urgent = urgent; $("zTimer").classList.toggle("urgent", urgent); }
  zSetText("zProg", progPct(zb.done.size, pool.length));
}

function spawnZombie() {
  const alive = zAlive();
  if (alive.length >= (gw ? GW_ON_SCREEN : 4)) return;
  // เว้นระยะไม่ให้ซอมบี้ตัวใหม่ซ้อนกับตัวที่เพิ่งออกมา
  if (zWalking().some((z) => z.x > ZW - (gw ? 85 * zU : Math.max(90, 78 * zU)))) return;
  const usedPinyin = new Set(alive.map((z) => z.word[1]));
  const next = gw && gwTake();
  if (gw && !next) return;                          // โหมดเขียน: ข้อมูลเส้นขีดยังไม่มา
  let w = next ? next.word : pick(pool), guard = 0;
  while (!gw && usedPinyin.has(w[1]) && guard++ < 200) w = pick(pool);
  // ซอมบี้ประจำย่านนี้ ไม่ให้หน้าซ้ำกับตัวล่าสุด (ภาพของย่านใหม่ยังไม่มา → ใช้แบบที่มีอยู่)
  const ready = ZA ? Object.values(ZA.zombies).filter((a) => zReady(a.src)) : [];
  const cast = ZA ? zCast(zb.ring, Math.floor(zb.kills / Z_PLACE_KILLS)).map((id) => ZA.zombies[id]).filter((a) => ready.includes(a)) : [];
  const arts = (cast.length > 1 ? cast : ready).filter((a) => a !== zb.lastArt);
  const z = {
    word: w, x: zSpawnX(), speed: zSpeed() * rand(0.9, 1.1),
    phase: rand(0, 6.28), cyc: Math.random(), hit: false, dead: false, fall: 0,
    scale: rand(0.9, 1.08), art: arts.length ? pick(arts) : null,
  };
  zb.lastArt = z.art;
  z.bubble = makeZombieBubbleSprite(zFirst(w[0]));
  if (next) {                                       // เดินช้ากว่าโหมดเลือกคำ → เกิดชิดขอบจอ จะได้เห็นตัวเร็ว
    z.x = Math.min(z.x, ZW + 24 * zU);
    gwJoin(z, next, zb.kills);
  }
  zb.zombies.push(z);
}

function refreshZOptions() {
  // ปุ่มพินอิน: ใส่คำของซอมบี้ที่อยู่บนจอก่อน (ตัวที่ใกล้ตำรวจสุดมาก่อน) แล้วเติมตัวหลอก
  const onScreen = zAlive().sort((a, b) => a.x - b.x).map((z) => z.word);
  const chosen = [], used = new Set();
  for (const w of onScreen) {
    if (chosen.length >= 4) break;
    if (!used.has(w[1])) { chosen.push(w); used.add(w[1]); }
  }
  let guard = 0;
  while (chosen.length < 4 && guard++ < 800) {
    const w = pick(pool);
    if (!used.has(w[1])) { chosen.push(w); used.add(w[1]); }
  }
  zb.options = shuffle(chosen);
}

function ensureZPlayable() {
  if (gw) return;                                   // โหมดเขียนไม่มีปุ่ม
  const active = new Set(zAlive().map((z) => z.word[1]));
  if (active.size && !zb.options.some((w) => active.has(w[1]))) {
    refreshZOptions();
    renderZOptions();
  }
}

function renderZOptions() {
  zoptBtns.forEach((btn, i) => {
    const w = zb.options[i];
    btn.textContent = w ? zFirst(w[1]) : "";
    btn.classList.remove("flash-wrong", "flash-right");
  });
}

function fireZOption(i) {
  if (!zb || zb.paused || zb.ending) return;
  const now = performance.now();
  if (now < zb.stunUntil) return;
  const w = zb.options[i];
  if (!w) return;
  let target = null;
  for (const z of zAlive()) if (z.word[1] === w[1] && (!target || z.x < target.x)) target = z;

  if (target) {
    zShoot(target, w);
    zoptBtns[i].classList.add("flash-right");
    setTimeout(() => zoptBtns[i].classList.remove("flash-right"), 250);
    refreshZOptions();
    renderZOptions();
  } else {
    // ทายผิด → อาวุธยิงไม่ออก
    const wp = zWeapon();
    zb.combo = 0;
    zb.score = Math.max(0, zb.score - 5);
    zb.stunUntil = now + 500;
    wp.miss();
    zoptBtns[i].classList.add("flash-wrong");
    setTimeout(() => zoptBtns[i].classList.remove("flash-wrong"), 400);
    const wf = $("zWrongFlash");
    wf.classList.remove("hide"); wf.classList.add("show");
    setTimeout(() => { wf.classList.remove("show"); wf.classList.add("hide"); }, 80);
    updateZombieHUD();
  }
}

// ตอบถูก (w = คำที่ผู้เล่นเลือกหรือเขียน): ยิงซอมบี้ target
function zShoot(target, w) {
  target.hit = true;
  zb.combo++;
  const distBonus = Math.round(Math.max(0, (target.x - zPoliceX()) / Math.max(ZW, 1)) * 10);
  const pts = 10 + distBonus + Math.min(zb.combo - 1, 5) * 2;
  zb.score += pts;
  zb.kills++;
  zb.done.add(target.word[0]);
  // weapon upgrade check — compare against current equipped weapon
  const newWp = zWeapon();
  if (newWp.id !== zb.weaponId) {
    zb.weaponId = newWp.id;
    zb.upgradeFlash = 1.5;
    sfx.upgrade();
    // ชื่อปืนใหม่ลอยเหนือหัวตำรวจ — กล่องคำแปลจะได้ยังขึ้นทุกคำ
    const top = $("zombie").querySelector(".hud-weapon").getBoundingClientRect().bottom + 18;
    zb.floaters.push({ x: zPoliceX(), y: Math.max(top, zGroundY() - 142 * zU), text: "ได้ " + newWp.name + "!", age: 0, life: 1.7, rise: 9, keep: true });
  }
  const wp = newWp;
  zb.fireT = 0; zb.flash = wp.flash * 1.6; zb.shake = wp.shake;
  const tip = zGunTip();
  // burst fire for SMG/HMG
  for (let s = 0; s < wp.burst; s++) {
    const delay = s * (wp.burst > 3 ? 58 : 70) + (wp.style === "lob" ? 130 : 0);   // ระเบิดมือออกจากมือตอนเหวี่ยงแขนถึงหน้า
    setTimeout(() => {
      if (!zb || zb.ending) return;
      zb.bullets.push({ x: tip.x, y: tip.y + rand(-3, 3) * zU, from: tip, target, wp, seed: rand(0, 100), color: wp.color, style: wp.style,
                        hitVol: s ? 0.4 : wp.vol });   // ยิงรัว: นัดแรกดังสุด
      if (wp.burst > 1) zb.flash = wp.flash * 1.6;
    }, delay);
  }
  wp.fire();
  // ควันปากกระบอก (ธนู ระเบิดมือ ไฟ เลเซอร์ และสายฟ้าไม่มี)
  if (wp.smoke !== false) {
    for (let i = 0; i < 3; i++) {
      zAddParticle({ kit: "puff", x: tip.x + rand(0, 10) * zU, y: tip.y + rand(-5, 3) * zU, vx: rand(20, 80), vy: rand(-45, -15),
                     life: rand(0.35, 0.6), age: 0, r: rand(0.14, 0.24) * zU, grow: 0.8, rot: rand(0, 6) });
    }
  }
  zb.floaters.push({ x: target.x, y: Math.max(26, zBubblePos(target).y - 8), text: "+" + pts, age: 0, life: 0.9 });
  showToast(`<span class="toast-zh">${w[0]}</span> <span class="toast-py">${w[1]}</span> <span class="toast-eq">=</span> <span class="toast-th">${w[2]}</span>`, "ztoast", 3000);
  speakWordHit(w);
  updateZombieHUD();
  zPlaceToast();       // หลังอัปเดต HUD เพราะกล่องคะแนนกว้างขึ้นตามชื่ออาวุธ
}
// โหมดเขียนคำ (js/23-gamewrite.js): รายการเรียงตามลำดับเกิด = ลำดับที่จะถึงรถ
const zWriteApi = {
  bar: $("zombieBar"),
  list: () => (zb ? zAlive() : []),
  dist: (z) => z.x - zHitX(),
  enter: (z) => (z.x > ZW - 46 * zU ? 85 * zU : 0),
  fire: (z) => zShoot(z, z.word),
  mark: (z, on) => { z.bubble = makeZombieBubbleSprite(zFirst(z.word[0]), on); },
};
zoptBtns.forEach((btn, i) => btn.addEventListener("pointerdown", (e) => { e.preventDefault(); fireZOption(i); }));

// คำจีนอยู่ในบับเบิ้ลที่วาดบน canvas เหนือหัวซอมบี้ — hit-test เฉพาะพื้นที่บับเบิ้ล
zcanvas.addEventListener("click", (e) => {
  if (!zb || zb.paused || zb.ending) return;
  const r = zcanvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * ZW / Math.max(1, r.width);
  const y = (e.clientY - r.top) * ZH / Math.max(1, r.height);
  const target = zAlive().sort((a, b) => a.x - b.x).find((z) => {
    const b = z.bubble, p = zBubblePos(z);
    return x >= p.x && x <= p.x + b.w && y >= p.y && y <= p.y + b.h;
  });
  if (target) crOpenCanvasTextBubble(target.word[0], e.clientX, e.clientY);
});

function killZombie(z, boom, wp) {
  z.dead = true; z.fall = 0;
  z.push = wp ? wp.push * 4 * zU : 0;                // ปืนแรงกว่า = กระเด็นไกลกว่า (ความเร็วเริ่ม, หน่วงลงใน zUpdate)
  sfx.groan();
  const y = zGroundY() - 62 * z.scale * zU;
  // เมือกเขียวกระเซ็น + หยดเมือก + ดาว (ไม่มีเลือด)
  if (!boom) zAddParticle({ kit: "goo", x: z.x, y, vx: 30, vy: 0, life: 0.45, age: 0, r: 0.62 * zU, grow: 0.25, rot: rand(0, 6), fade: true });
  for (let i = 0; i < 10; i++) {
    const a = rand(-2.7, 0.2), sp = rand(110, 300) * zU;
    zAddParticle({ kit: "drop", x: z.x, y, vx: Math.cos(a) * sp + 60, vy: Math.sin(a) * sp,
                   life: rand(0.45, 0.8), age: 0, r: rand(0.22, 0.5) * zU, gravity: true, spin: true, fade: true });
  }
  for (let i = 0; i < 4; i++) {
    const a = rand(-2.6, -0.5), sp = rand(120, 240) * zU;
    zAddParticle({ kit: "star", x: z.x, y: y - 14 * zU, vx: Math.cos(a) * sp + 30, vy: Math.sin(a) * sp,
                   life: rand(0.55, 0.9), age: 0, r: rand(0.24, 0.44) * zU, gravity: true, rot: rand(0, 6), vr: rand(-7, 7), fade: true });
  }
}
// ผลตอนโดนของปืนพิเศษ: ไฟลุกท่วมตัว / ประกายไฟฟ้า
function zBurn(z) {
  const y = zGroundY() - 58 * z.scale * zU;
  for (let i = 0; i < 6; i++) {
    zAddParticle({ img: Z_BOOM[i % 2], x: z.x + rand(-16, 16) * zU, y: y + rand(-26, 30) * zU, vx: rand(10, 60), vy: rand(-60, -20),
                   life: rand(0.4, 0.75), age: -i * 0.04, r: rand(26, 44) * zU, rot: rand(0, 6) });
  }
  for (let i = 0; i < 2; i++) {
    zAddParticle({ img: Z_BOOM[2], x: z.x + rand(-10, 14) * zU, y: y - 20 * zU, vx: rand(0, 40), vy: rand(-80, -40), life: rand(0.7, 1), age: -0.2, r: rand(30, 46) * zU, rot: rand(0, 6), a: 0.6 });
  }
}
function zZap(z, color) {
  const y = zGroundY() - 58 * z.scale * zU;
  for (let i = 0; i < 18; i++) {
    const a = rand(0, 6.28), sp = rand(120, 380) * zU;
    zAddParticle({ x: z.x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.5), age: 0, r: rand(1.4, 3.4) * zU, color: i % 3 ? color : "#ffffff" });
  }
}
// ไฟกับควันสมจริง ใช้ภาพชุดเดียวกับเกมปลดระเบิด — ระเบิดมือ/ปืนยิงลูกระเบิด/ปืนใหญ่/บาซูก้า (s = ขนาด)
function zExplode(x, y, s = 1) {
  for (let i = 0; i < 6; i++) {
    zAddParticle({ img: Z_BOOM[2], x: x + rand(-20, 20) * zU, y: y + rand(-14, 14) * zU, vx: rand(-34, 34), vy: rand(-70, -24),
                   life: rand(0.8, 1.35), age: -0.10 - i * 0.03, r: rand(46, 78) * zU * s, rot: rand(0, 6), a: 0.75 });
  }
  for (let i = 0; i < 4; i++) {
    zAddParticle({ img: Z_BOOM[i % 2], x: x + rand(-12, 12) * zU, y: y + rand(-10, 10) * zU, vx: rand(-24, 24), vy: rand(-40, 0),
                   life: rand(0.35, 0.6), age: -i * 0.03, r: rand(62, 88) * zU * s, rot: rand(0, 6) });
  }
  for (let i = 0; i < 16; i++) {
    const a = rand(-3.14, 0.2), sp = rand(160, 460) * zU * s;
    zAddParticle({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.4, 0.9), age: 0, r: rand(1.6, 4) * zU,
                   color: pick(["#ff6a3a", "#ffaa3a", "#ffd76a"]), gravity: true });
  }
}

function zUpdate(dt) {
  zb.clock += dt;
  if (zb.fireT >= 0 && (zb.fireT += dt) >= Z_FIRE[zb.weaponId]) zb.fireT = -1;
  zb.placeFade = Math.max(0, zb.placeFade - dt / 1.1);
  zb.flash = Math.max(0, zb.flash - dt);
  zb.shake = Math.max(0, zb.shake - dt);
  zb.upgradeFlash = Math.max(0, zb.upgradeFlash - dt);
  if (zb.ending) {
    // รถจอด ซอมบี้ย่ำอยู่กับที่ ตำรวจตกใจจนนั่งมึน
    for (const z of zWalking()) { z.cyc += dt * 1.1; z.phase += dt * 6; }
    zStepParticles(dt);
    zb.endTimer -= dt;
    if (zb.endTimer <= 0) zombieGameOver(false);
    return;
  }
  zb.elapsed += dt;
  zb.timeLeft -= dt;
  // รถค่อย ๆ ขับหนีไปทางซ้าย → ฉากเลื่อนไปทางขวา (zb.scroll = px); ซอมบี้เดินเร็วกว่ารถเสมอ เท้าจึงไม่ไถล
  const drive = 30 * zU * dt;
  zb.scroll += drive;
  zb.sky += dt;
  if (zDuration && zb.timeLeft <= 0) { zb.timeLeft = 0; updateZombieHUD(); zombieGameOver(true); return; }

  zb.spawnTimer += dt;
  if (zb.spawnTimer >= zb.nextSpawn) {
    zb.spawnTimer = 0;
    zb.nextSpawn = gw ? GW_SPAWN : zSpawnInterval();
    spawnZombie();
    ensureZPlayable();
  }
  if (gw) gwTick(dt);

  if ((zb.artT -= dt) <= 0) { zb.artT = 0.4; zArtStep(); }   // เป็นจังหวะ ไม่ใช่ทุกเฟรม (เน็ตหลุด = ขอใหม่ไม่ถี่เกินไป)
  // ครบทุก Z_PLACE_KILLS ตัวเข้าย่านใหม่ (รอภาพโหลดเสร็จก่อน)
  const place = zb.order[Math.floor(zb.kills / Z_PLACE_KILLS) % zb.order.length];
  if (ZA && place !== zb.place && !zb.placeFade && zReady(...zPlaceSrcs(place))) { zb.placePrev = zb.place; zb.place = place; zb.placeFade = 1; }

  const hitX = zHitX();
  const moving = zWalking().sort((a, b) => a.x - b.x);
  moving.forEach((z, i) => {
    z.x -= z.speed * dt;
    z.phase += dt * 6;
    // รอบเดินตามระยะที่เท้าเดินบนถนนจริง (ความเร็วบนจอ + ความเร็วรถ), ไม่เกิน 2.2 รอบ/วินาที
    if (z.art) z.cyc += Math.min(2.2 * dt, (z.speed * dt + drive) / (z.art.stride * z.scale * zU));
    // ซอมบี้ตัวหลังวิ่งเร็วกว่า → ไม่ให้แซงซ้อนตัวหน้า
    if (i > 0) z.x = Math.max(z.x, moving[i - 1].x + Math.max(64, 60 * zU));
    if (z.hit) z.x = Math.max(z.x, hitX);          // ตอบถูกแล้ว: เดินต่อจนกระสุนถึงตัว แต่ไม่ทำให้แพ้
    else if (z.x <= hitX) {
      zb.ending = true; zb.endTimer = Z_LOSE; zb.shake = 0.5; zb.fireT = -1;
      if (gw) gwAim(null);
      sfx.damage();
      const wf = $("zWrongFlash");
      wf.classList.remove("hide"); wf.classList.add("show");
      setTimeout(() => { wf.classList.remove("show"); wf.classList.add("hide"); }, 140);   // แค่วาบ ให้เห็นท่าตกใจของตำรวจ
    }
  });
  for (let i = zb.zombies.length - 1; i >= 0; i--) {
    const z = zb.zombies[i];
    if (!z.dead) continue;
    z.x += drive + z.push * dt;                      // ล้มแล้ว: ติดไปกับถนน + แรงกระเด็น
    z.push *= Math.exp(-4 * dt);
    const before = z.fall;
    z.fall += dt;
    if (before < Z_DIE && z.fall >= Z_DIE) {         // สลายเป็นควัน
      for (let j = 0; j < 5; j++) {
        zAddParticle({ kit: "puff", x: z.x + rand(5, 95) * z.scale * zU, y: zGroundY() - rand(8, 34) * zU, vx: rand(-20, 20), vy: rand(-50, -15),
                       life: rand(0.35, 0.65), age: 0, r: rand(0.35, 0.6) * zU, grow: 0.6, rot: rand(0, 6) });
      }
    }
    if (z.fall > Z_DIE + Z_FADE) zb.zombies.splice(i, 1);
  }
  for (let i = zb.bullets.length - 1; i >= 0; i--) {
    const b = zb.bullets[i];
    b.x += (Z_SPEED[b.style] || 2400) * dt;
    if (b.style === "flame" && b.x < b.target.x) {   // สายไฟ: ปล่อยเปลวตามทางที่ไฟพุ่งไป ยิ่งไกลยิ่งบาน
      const q = Math.min(1, (b.x - b.from.x) / Math.max(1, b.target.x - b.from.x));
      zAddParticle({ img: Z_BOOM[zb.particles.length % 2], x: b.x, y: b.y + rand(-4, 4) * zU - q * 8 * zU, vx: 260, vy: rand(-30, 6),
                     life: rand(0.26, 0.42), age: 0, r: (13 + 26 * q) * zU, rot: rand(0, 6) });
    }
    if (b.x >= b.target.x - 10) {
      const wp = b.wp, z = b.target, y = zGroundY() - 58 * z.scale * zU;
      sfx.bulletHit(wp.hit, b.hitVol);
      if (b.style === "beam" || b.style === "bolt") {
        zAddParticle({ ray: b.style, x: b.from.x, y: b.from.y, x1: z.x, y1: y, vx: 0, vy: 0, seed: b.seed, color: b.color, life: b.style === "beam" ? 0.18 : 0.26, age: 0 });
        zZap(z, b.color);
        sfx.sizzle();
      } else if (b.style === "flame") { zBurn(z); sfx.sizzle(); }
      if (wp.boom) {
        zExplode(z.x, zGroundY() - 58 * zU, wp.boom);
        zb.shake = Math.max(zb.shake, 0.3 + 0.2 * wp.boom);
        if (b.style === "shell" || b.style === "ball") sfx.meteorBoom(0.32);
      }
      killZombie(z, wp.boom || b.style === "flame", wp); zb.bullets.splice(i, 1);
    }
  }
  zStepParticles(dt);
  for (let i = zb.floaters.length - 1; i >= 0; i--) {
    const f = zb.floaters[i];
    f.age += dt; f.y -= (f.rise || 45) * dt;
    if (f.age >= f.life) zb.floaters.splice(i, 1);
  }
  updateZombieHUD();
}

function zStepParticles(dt) {
  for (let i = zb.particles.length - 1; i >= 0; i--) {
    const p = zb.particles[i];
    p.age += dt;
    if (p.age < 0) continue;                         // หน่วงเวลา (ควันออกหลังไฟ)
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.gravity) p.vy += 520 * zU * dt; else { p.vx *= 0.96; p.vy *= 0.97; }
    if (p.vr) p.rot += p.vr * dt;
    if (p.spin) p.rot = Math.atan2(p.vy, p.vx) - Math.PI / 2;     // หยดเมือกหันตามทางที่กระเด็น
    if (p.age >= p.life) zb.particles.splice(i, 1);
  }
}
function zAddParticle(p) {
  if (zb.particles.length < 160) zb.particles.push(p);
}

/* ---- ฉากหลัง ----
   ท้องฟ้า (ภาพเดียว) → เมฆ 3 ก้อน → แถบไกล → แถบใกล้ (ร้าน + ทางเท้า + ถนนในภาพเดียว)
   รถขับไปทางซ้าย ฉากจึงเลื่อนไปทางขวา; แถบต่อกันวนได้ และมีขอบซ้ำ PAD px ทับกันกันรอยต่อ */
function zBlitStrip(c, strip, scroll, base, scale) {
  const [src, tileW, pad, h, ppu, top] = strip, s = crImgs[src];
  if (!s || !s.ok) return;
  const k = scale / ppu, step = tileW * k, dw = (tileW + pad) * k, dh = h * k, y = base - top * scale;
  for (let x = ((scroll % step) + step) % step - step; x < ZW; x += step) c.drawImage(s.img, x, y, dw, dh);
}
function zDrawPlace(c, id) {
  const gy = zGroundY(), p = ZA && ZA.places[id];
  const sky = zSky(id);
  c.drawImage(sky.cv, 0, 0, sky.w, sky.h);
  if (!p) { c.fillStyle = "#2a2745"; c.fillRect(0, gy - 6, ZW, ZH - gy + 6); return; }
  for (let i = 0; i < 3; i++) {
    const s = (0.62 + i * 0.2) * Math.min(1.5, zB), w = 420 * s, span = ZW + w;
    const x = ((ZW * (0.18 + i * 0.41) + zb.sky * (3 + i * 2)) % span) - w / 2;
    c.globalAlpha = 0.34;
    zKit(c, i === 1 ? "cloudb" : "clouda", x, gy * (0.30 + i * 0.13), s);
  }
  c.globalAlpha = 1;
  zBlitStrip(c, p.far, zb.scroll * 0.3, gy - p.lift * zB, zB * p.farScale);
  zBlitStrip(c, p.near, zb.scroll, gy, zB);
  const foot = gy + 58 * zB;
  if (foot < ZH) { c.fillStyle = p.base; c.fillRect(0, foot, ZW, ZH - foot); }
}
function zDrawBackground(c) {
  // เข้าย่านใหม่ (placeFade 1 → 0): ฉากเก่ามืดลง แล้วฉากใหม่สว่างขึ้น — วาดทีละฉาก ไม่ซ้อนสองฉากพร้อมกัน
  const f = zb.placeFade;
  const id = f > 0.5 && zb.placePrev ? zb.placePrev : zb.place;
  zDrawPlace(c, id);
  if (id === "snow") zDrawSnow(c);
  if (f > 0) {
    c.fillStyle = `rgba(8,6,30,${Math.min(1, (f > 0.5 ? 1 - f : f) * 2)})`;
    c.fillRect(0, 0, ZW, zGroundY() + 58 * zB);
  }
}

// หิมะโปรย (วาดเป็น path เดียว ไม่มีภาพเพิ่ม)
function zDrawSnow(c) {
  c.fillStyle = "rgba(240,248,255,.8)";
  c.beginPath();
  for (let i = 0; i < 44; i++) {
    const s = 1.1 + (i % 4) * 0.55, h = zGroundY() + 50 * zB;
    const x = (((i * 137.5 + Math.sin(zb.clock * 0.9 + i) * 14 + zb.scroll * (0.3 + 0.2 * (i % 4))) % ZW) + ZW) % ZW, y = (i * 71.3 + zb.clock * (24 + 13 * (i % 4))) % h;
    c.moveTo(x + s, y); c.arc(x, y, s, 0, 6.28);
  }
  c.fill();
}

// ไฟไซเรนบนรถ: สลับแดง/น้ำเงิน
function zDrawTruck(c, front) {
  const x = zPoliceX(), gy = zGroundY(), y = gy - zTruckBob();
  if (!front) {
    c.fillStyle = "rgba(6,4,24,0.42)";
    c.beginPath(); c.ellipse(x - 85 * zU, gy + 3 * zU, 132 * zU, 7 * zU, 0, 0, 6.28); c.fill();
    zKit(c, "truck_back", x, y, zU);
    const red = (zb.clock * 2.2) % 1 < 0.5;
    glowOn(c);
    c.globalAlpha = 0.75;
    const r = 44 * zU;
    c.drawImage(red ? zRedSprite : zBlueSprite, x - 60 * zU - r, y - 117 * zU - r, r * 2, r * 2);
    c.globalAlpha = 1;
    glowOff(c);
    return;
  }
  zKit(c, "truck_front", x, y, zU);
  for (const w of Z_WHEELS) if (x + w * zU > -30 * zU) zKit(c, "wheel", x + w * zU, gy - 13.4 * zU, zU, -zb.scroll / (18.5 * zU));
}

function zDrawPolice(c) {
  const x = zPoliceX(), y = zGroundY() - Z_BED * zU - zTruckBob();
  const p = ZA && ZA.police[zb.ending ? "lose" : zGunShown()], s = p && crImgs[p.src];
  if (!s || !s.ok) {                                // ภาพยังไม่มา: ตุ๊กตาง่าย ๆ
    c.fillStyle = "#2f6fe0"; c.beginPath(); c.ellipse(x, y - 34 * zU, 17 * zU, 34 * zU, 0, 0, 6.28); c.fill();
    c.fillStyle = "#ffc9a0"; c.beginPath(); c.arc(x, y - 82 * zU, 23 * zU, 0, 6.28); c.fill();
    return;
  }
  let a, i;
  if (zb.ending) {
    a = p.anims.lose;
    i = Math.min(a[1] - 1, Math.floor((1 - zb.endTimer / Z_LOSE) * 1.25 * a[1]));
  } else if (zb.fireT >= 0) {
    a = p.anims.fire;
    i = Math.min(a[1] - 1, Math.floor(zb.fireT / Z_FIRE[zb.weaponId] * a[1]));
  } else {
    a = p.anims.idle;
    i = Math.floor(zb.clock / 1.7 * a[1]) % a[1];
  }
  zFrame(c, s.img, p.f[a[0] + Math.max(0, i)], x, y, zU);
}

// แสงปากกระบอก (ปืนกับบาซูก้าเท่านั้น): แสงฟุ้ง + ดาวไฟ ไม่สร้าง gradient ใหม่
function zDrawMuzzleFlash(c) {
  const mz = zWeapon().mz;
  if (zb.flash <= 0 || zb.ending || !mz) return;
  const tip = zGunTip(), fa = Math.min(1, zb.flash / 0.07), u = zU * mz[2];
  glowOn(c);
  c.globalAlpha = fa * 0.9;
  c.drawImage(mz[0][1] === "f" ? zGlowSprite : zBlueSprite, tip.x - 46 * u, tip.y - 46 * u, 100 * u, 92 * u);
  glowOff(c);
  c.globalAlpha = fa;
  for (const [col, big, small] of [[mz[0], 25, 10], [mz[1], 15, 6]]) {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283, rad = (i % 2 ? small : big) * u;
      c.lineTo(tip.x + 8 * u + Math.cos(a) * rad * 1.25, tip.y + Math.sin(a) * rad);
    }
    c.closePath(); c.fill();
  }
  c.globalAlpha = 1;
}

function zDrawZombie(c, z) {
  const gy = zGroundY(), s = z.scale * zU;
  const img = z.art && crImgs[z.art.src];
  const fade = z.dead ? 1 - Math.min(1, Math.max(0, (z.fall - Z_DIE) / Z_FADE)) : 1;
  c.fillStyle = `rgba(6,4,24,${0.4 * fade})`;
  c.beginPath(); c.ellipse(z.x + (z.dead ? 45 * s * Math.min(1, z.fall / 0.45) : 0), gy + 2, (z.dead ? 40 : 25) * s, 5.5 * s, 0, 0, 6.28); c.fill();
  if (!img || !img.ok) {
    c.globalAlpha = fade;
    c.fillStyle = "#7fc45a"; c.beginPath(); c.ellipse(z.x, gy - 50 * s, 24 * s, 50 * s, 0, 0, 6.28); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(z.x - 13 * s, gy - 72 * s, 7 * s, 0, 6.28); c.arc(z.x + 3 * s, gy - 72 * s, 7 * s, 0, 6.28); c.fill();
    c.globalAlpha = 1;
    return;
  }
  const an = z.art.anims;
  const i = z.dead ? an.die[0] + Math.min(an.die[1] - 1, Math.floor(z.fall / Z_DIE * an.die[1]))
    : an.walk[0] + Math.floor(z.cyc * an.walk[1]) % an.walk[1];
  c.globalAlpha = fade;
  zFrame(c, img.img, z.art.f[i], z.x, gy, s);
  c.globalAlpha = 1;
}

const Z_SPEED = { beam: 6500, bolt: 6500, flame: 1500, ball: 1900, shell: 2000 };   // px/วินาที (นอกนั้น 2400)
// ลำแสงเลเซอร์ (ตรง 3 ชั้น) / สายฟ้า (หยักสุ่มใหม่ทุกเฟรม + แขนงสั้น), a = ความทึบ
function zDrawRay(c, kind, x0, y0, x1, y1, color, a, seed) {
  glowOn(c);
  c.lineCap = c.lineJoin = "round";
  const path = () => {
    c.beginPath(); c.moveTo(x0, y0);
    if (kind === "bolt") {
      const n = Math.max(4, Math.round((x1 - x0) / (34 * zU))), r = seededRng(Math.floor(seed * 97 + zb.clock * 28));
      for (let i = 1; i < n; i++) {
        const q = i / n, x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q + (r() - 0.5) * 38 * zU;
        c.lineTo(x, y);
        if (r() < 0.22) { c.lineTo(x + (r() - 0.2) * 34 * zU, y + (r() - 0.5) * 60 * zU); c.moveTo(x, y); }
      }
    }
    c.lineTo(x1, y1);
  };
  path();
  const w = kind === "beam" ? [17, 9, 3.6] : [11, 5, 2.2];
  [[color, 0.30], [color, 0.75], ["#ffffff", 1]].forEach(([col, k], i) => { c.globalAlpha = a * k; c.strokeStyle = col; c.lineWidth = w[i] * zU; c.stroke(); });
  glowOff(c);
  c.globalAlpha = 1;
}
function zDrawBullet(c, b) {
  const tip = b.from;
  if (b.style === "flame") return;                    // วาดเป็นอนุภาคไฟ
  if (b.style === "beam" || b.style === "bolt") {
    const y1 = zGroundY() - 58 * b.target.scale * zU, q = Math.min(1, (b.x - tip.x) / Math.max(1, b.target.x - tip.x));
    zDrawRay(c, b.style, tip.x, tip.y, Math.min(b.x, b.target.x), tip.y + (y1 - tip.y) * q, b.color, 1, b.seed);
    return;
  }
  if (b.style === "ball") {
    glowOn(c); c.globalAlpha = 0.5;
    c.drawImage(zGlowSprite, b.x - 62 * zU, b.y - 17 * zU, 62 * zU, 34 * zU);
    glowOff(c); c.globalAlpha = 1;
    zKit(c, "ball", b.x, b.y, zU * 1.25, b.x * 0.02);
    return;
  }
  if (b.style === "shell") {
    const dist = Math.max(b.target.x - tip.x, 1), q = Math.min(1, (b.x - tip.x) / dist), h = Math.min(60 * zU, dist * 0.16);
    zKit(c, "shell", b.x, b.y - Math.sin(q * 3.14) * h, zU * 1.3, Math.atan2(-Math.cos(q * 3.14) * 3.14 * h, dist));
    return;
  }
  if (b.style === "pellets") {                        // ลูกปราย 7 เม็ด บานออกตามระยะ
    glowOn(c); c.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const d = b.x - tip.x, k = (i - 3) / 3, x = b.x - ((i * 37) % 5) * 7 * zU, y = b.y + k * Math.min(34 * zU, d * 0.075), y0 = b.y + k * Math.min(34 * zU, Math.max(0, d - 26 * zU) * 0.075);
      c.globalAlpha = 0.5; c.strokeStyle = b.color; c.lineWidth = 6 * zU;
      c.beginPath(); c.moveTo(Math.max(tip.x, x - 26 * zU), y0); c.lineTo(x, y); c.stroke();
      c.globalAlpha = 1; c.strokeStyle = "#fff6c8"; c.lineWidth = 2.6 * zU;
      c.beginPath(); c.moveTo(Math.max(tip.x, x - 18 * zU), y0); c.lineTo(x, y); c.stroke();
    }
    glowOff(c);
    return;
  }
  if (b.style === "arrow") {
    zKit(c, "arrow", b.x - 40 * zU, b.y, zU);
  } else if (b.style === "lob") {
    const dist = Math.max(b.target.x - tip.x, 1), q = Math.min(1, (b.x - tip.x) / dist);
    zKit(c, "grenade", b.x, b.y - Math.sin(q * 3.14) * 70 * zU + q * 14 * zU, zU, q * 9);
  } else if (b.style === "rocket") {
    glowOn(c);
    c.globalAlpha = 0.9;
    c.drawImage(zGlowSprite, b.x - 74 * zU, b.y - 22 * zU, 70 * zU, 44 * zU);
    glowOff(c);
    c.globalAlpha = 1;
    zKit(c, "rocket", b.x, b.y, zU * 1.2);
  } else {
    glowOn(c);
    c.lineCap = "round";
    const x0 = Math.max(tip.x, b.x - 70 * zU);
    c.globalAlpha = 0.45; c.strokeStyle = b.color; c.lineWidth = 9 * zU;
    c.beginPath(); c.moveTo(x0, b.y); c.lineTo(b.x, b.y); c.stroke();
    c.globalAlpha = 1; c.strokeStyle = "#fff6c8"; c.lineWidth = 3 * zU;
    c.beginPath(); c.moveTo(x0, b.y); c.lineTo(b.x, b.y); c.stroke();
    glowOff(c);
  }
}

// อนุภาค: kit = ชิ้นภาพ Blender (เมือก/ดาว/ควัน), img = ไฟ-ควันสมจริงชุดเดียวกับเกมระเบิด, นอกนั้น = สะเก็ดไฟกลม
function zDrawParticles(c) {
  for (const p of zb.particles) {
    if (p.age < 0) continue;
    const q = p.age / p.life;
    if (p.ray) zDrawRay(c, p.ray, p.x, p.y, p.x1, p.y1, p.color, 1 - q, p.seed);   // แสงค้างหลังโดนตัว
    else if (p.kit) {
      c.globalAlpha = p.fade ? Math.min(1, (1 - q) * 2.2) : 1 - q;
      const s = p.r * (p.grow ? 0.35 + 0.65 * Math.min(1, q * 5) + p.grow * q : 1);
      zKit(c, p.kit, p.x, p.y, s, p.rot || 0);
    } else if (p.img) {
      const im = crImgs[p.img];
      if (!im || !im.ok) continue;
      const r = p.r * (0.45 + 0.75 * Math.pow(q, 0.45));
      c.globalAlpha = Math.min(1, (1 - q) * 1.7) * (p.a || 1);
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.drawImage(im.img, -r, -r, r * 2, r * 2); c.restore();
    }
  }
  glowOn(c);
  for (const p of zb.particles) {
    if (p.kit || p.img || p.ray || p.age < 0) continue;
    c.globalAlpha = 1 - p.age / p.life;
    c.fillStyle = p.color;
    c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.28); c.fill();
  }
  glowOff(c);
  c.globalAlpha = 1;
}

function zDraw() {
  const c = zctx;
  zDrawBackground(c);
  const shx = zb.shake ? (Math.random() * 2 - 1) * 12 * (zb.shake / 0.5) : 0;
  const shy = zb.shake ? (Math.random() * 2 - 1) * 8 * (zb.shake / 0.5) : 0;
  c.save(); c.translate(shx, shy);
  // ตัวที่ล้มอยู่หลังตัวที่ยังเดิน, รถอยู่หน้าซอมบี้ (ข้างรถใกล้จอกว่าเลนเดิน)
  for (const z of zb.zombies) if (z.dead) zDrawZombie(c, z);
  zDrawTruck(c, false);
  for (const z of zb.zombies) if (!z.dead) zDrawZombie(c, z);
  zDrawPolice(c);
  zDrawTruck(c, true);
  zDrawMuzzleFlash(c);
  for (const b of zb.bullets) zDrawBullet(c, b);
  zDrawParticles(c);
  // บับเบิลคำวาดท้ายสุด ไม่ให้ตัวละครหรือควันบังตัวหนังสือ (ตัวที่ใกล้ตำรวจอยู่บนสุด)
  for (let i = zb.zombies.length - 1; i >= 0; i--) {
    const z = zb.zombies[i];
    if (z.dead) continue;
    const p = zBubblePos(z);
    c.drawImage(z.bubble.cv, p.x, p.y, z.bubble.w, z.bubble.h);
  }
  if (zb.floaters.length) {
    c.font = `800 ${Math.round(22 * Math.max(1, zU * 0.9))}px 'Noto Sans Thai', sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    // ขอบเข้มด้วย strokeText แทน shadowBlur (ถูกกว่ามากบน WebView)
    c.lineWidth = 5; c.strokeStyle = "rgba(20,14,46,.85)"; c.lineJoin = "round";
    for (const f of zb.floaters) {
      c.globalAlpha = Math.min(1, (1 - f.age / f.life) * 2);
      const x = f.keep ? Math.max(f.x, c.measureText(f.text).width / 2 + 10) : f.x;   // ชื่อปืนใหม่ไม่ตกขอบซ้าย
      c.strokeText(f.text, x, f.y);
      c.fillStyle = f.keep ? "#7dffb0" : "#ffd76a";
      c.fillText(f.text, x, f.y);
    }
    c.globalAlpha = 1;
  }
  c.restore();

  // แดงวาบเมื่อซอมบี้ใกล้ถึงรถ / ถึงแล้ว
  let red = 0;
  if (zb.ending) red = 0.45 * Math.max(0, zb.endTimer / Z_LOSE - 0.45) / 0.55;
  else {
    const closest = zAlive().reduce((m, z) => Math.min(m, z.x - zHitX()), Infinity);
    if (closest < 130) red = 0.26 * Math.max(0, 1 - closest / 130) * (0.7 + 0.3 * Math.sin(zb.clock * 9));
  }
  if (red > 0.01) { c.fillStyle = `rgba(210,20,30,${red})`; c.fillRect(0, 0, ZW, ZH); }
  // แสงทองตอนอัปเกรดอาวุธ
  if (zb.upgradeFlash > 0) {
    const ua = zb.upgradeFlash / 1.5, rr = 170 * zU;
    glowOn(c);
    c.globalAlpha = ua * 0.6;
    c.drawImage(zGlowSprite, zPoliceX() - rr, zGroundY() - 90 * zU - rr, rr * 2, rr * 2);
    glowOff(c);
    c.globalAlpha = 1;
  }
}
function zloop(t) {
  if (!zb) return;
  const dtMs = Math.max(0, t - zb.lastTime);   // เฟรมแรกอาจมีเวลาก่อน performance.now() ตอนเริ่ม → ห้ามติดลบ
  const dt = Math.min(dtMs / 1000, 0.05);
  zb.lastTime = t;
  zRQ.frame(dtMs, zb.paused || zb.ending);
  if (!zb.paused) zUpdate(dt);
  if (!zb) return;
  zDraw();
  requestAnimationFrame(zloop);
}

function zombieGameOver(win) {
  const s = zb;
  gwStop();
  zb = null;
  music.stop();
  stopSpeech();
  $("zWrongFlash").classList.remove("show");
  if (win) sfx.hit(); else sfx.over();
  showGameOver(win ? "รอดแล้ว! หมดเวลา" : "ซอมบี้ถึงตัวแล้ว!", s.score,
    `ยิงซอมบี้ ${s.kills} ตัว • ${levelDisplayName(currentLevel)} • ${DIFF[difficulty].label} • ${zDurLabel()}${gwOn("zombie") ? " • เขียนคำ" : ""}`,
    zombieBestKey(), { mode: "zombie", clear: win });
  // ทิ้งภาพของเกมที่จบ แล้วเตรียมชุดแรกของรอบหน้าไว้ — กด "เล่นอีกครั้ง" จะเข้าเกมได้เลย
  zLoadArt();
}

$("zPauseBtn").addEventListener("click", () => {
  if (!zb || zb.paused) return;
  zb.paused = true;
  music.pause();
  sfx.click();
  $("zPauseOverlay").classList.add("show");
});
$("zResumeBtn").addEventListener("click", () => {
  if (!zb) return;
  zb.paused = false;
  zb.lastTime = performance.now();
  music.resume();
  sfx.click();
  $("zPauseOverlay").classList.remove("show");
});
$("zQuitBtn").addEventListener("click", () => {
  sfx.click();
  if (zb) saveBest(zombieBestKey(), zb.score);
  gwStop();
  zb = null;
  crSheets.forEach(crDrop);
  music.stop();
  stopSpeech();
  $("zPauseOverlay").classList.remove("show");
  $("zWrongFlash").classList.remove("show");
  exitToSetup("zombie");
  updateBestLine();
});
$("zMuteBtn").addEventListener("click", () => toggleMute());

