"use strict";
/* ================= ตัววาด 3D ของเกมแข่งรถ (WebGL 1 ล้วน ไม่ใช้ไลบรารี) =================
   โมเดลทั้งหมดปั้นด้วย Blender (tools/race/) แล้วเก็บใน models/race/*.bin (รูปแบบไฟล์ดู rkit.py)
   - ฉาก: อบแสง + เงาไว้ในสีของจุดแล้ว → shader แค่ผสมหมอก, รถ/ประตู: คิดแสง + เงาสะท้อนสด (LIT)
   - ถนนโค้ง/ขึ้นเนินทำใน vertex shader (uBend) ทุกอย่างในฉากโค้งไปด้วยกัน; ตรรกะเกมยังเป็นถนนตรง
   - อนุภาค เงา ป้าย ใช้ quad ชุดเดียว ส่งเข้า GPU ครั้งเดียวต่อเฟรม
   แกน: x ขวา, y ขึ้น, -z ไปข้างหน้า, 1 หน่วย = 1 เมตร */

// ไฟล์ .bin → { meta, meshes: { ชื่อ: { lit, ic, s, o, vb, ib } } }; ไฟล์เสียหรือมาไม่ครบ = throw
function raceParse(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || dv.getUint32(0, true) !== 0x00314d52) throw new Error("not a model file");
  const hl = dv.getUint32(4, true), at = 8 + hl;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  if (buf.byteLength < at + head.size) throw new Error("model file is cut short");
  for (const m of Object.values(head.meshes)) {
    m.vb = new Uint8Array(buf, at + m.vo, m.vc * (m.lit ? 16 : 12));
    m.ib = new Uint16Array(buf, at + m.io, m.ic);
  }
  return head;
}

const RM = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
    return o;
  },
  persp(fovY, aspect, near, far) {
    const f = 1 / Math.tan(fovY / 2), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = 2 * far * near / (near - far);
    return o;
  },
  // ตำแหน่ง + หมุน (yaw รอบ y → pitch รอบ x → roll รอบ z) + ขนาด
  trs(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1, sy = s) {
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
    return new Float32Array([
      (a * e + b * d * f) * s, c * f * s, (-b * e + a * d * f) * s, 0,
      (-a * f + b * d * e) * sy, c * e * sy, (b * f + a * d * e) * sy, 0,
      b * c * s, -d * s, a * c * s, 0, x, y, z, 1]);
  },
};

const RACE_VS_BEND = "uniform mat4 uVP;uniform vec3 uEye;uniform vec2 uBend;vec4 bend(vec3 w){float d=max(0.,uEye.z-w.z);w.xy+=uBend*d*d;return uVP*vec4(w,1.);}";
const RACE_VS = `attribute vec4 aP;attribute vec4 aC;
#ifdef LIT
attribute vec3 aN;varying vec3 vN;varying vec3 vV;
#endif
uniform mat4 uM;uniform vec3 uS,uO;uniform vec2 uFogR;varying vec4 vC;varying float vF;${RACE_VS_BEND}
void main(){vec3 w=(uM*vec4(aP.xyz*uS+uO,1.)).xyz;gl_Position=bend(w);vC=aC;
vF=clamp((distance(w.xz,uEye.xz)-uFogR.x)*uFogR.y,0.,1.);
#ifdef LIT
vN=(uM*vec4(aN,0.)).xyz;vV=uEye-w;
#endif
}`;
const RACE_FS = `precision mediump float;varying vec4 vC;varying float vF;uniform vec3 uFog;
#ifdef LIT
varying vec3 vN;varying vec3 vV;uniform vec3 uPaint,uSun,uSunC,uSky,uGnd;uniform vec2 uFx;
#endif
void main(){vec3 c=vC.rgb;float glow=step(.9,vC.a);
#ifdef LIT
float paint=step(.5,vC.a)*(1.-glow),shine=step(.2,vC.a)*(1.-glow);
c=mix(c,c*uPaint,paint);vec3 n=normalize(vN),v=normalize(vV),r=reflect(-v,n);float nv=max(dot(n,v),0.);
vec3 l=c*(mix(uGnd,uSky,n.y*.5+.5)+uSunC*max(dot(n,uSun),0.));
vec3 env=mix(uGnd*.55,mix(uFog,uSky,clamp(r.y*1.4,0.,1.)),smoothstep(-.12,.10,r.y));
float f=.07+.55*pow(1.-nv,3.);
l=mix(l,l*(1.-f)+env*f,shine)+uSunC*shine*(.55*pow(max(dot(r,uSun),0.),46.)+.10*pow(max(dot(r,uSun),0.),6.));
c=mix(l,c*(1.+uFx.y*step(c.b,.35)*step(c.g,.35)),glow);c=mix(c,vec3(1.),uFx.x);
#endif
gl_FragColor=vec4(mix(c,uFog,vF*(1.-.55*glow)),1.);}`;
const RACE_QVS = `attribute vec3 aP;attribute vec2 aU;attribute vec4 aC;varying vec2 vU;varying vec4 vC;${RACE_VS_BEND}
void main(){gl_Position=bend(aP);vU=aU;vC=aC;}`;
const RACE_QFS = "precision mediump float;varying vec2 vU;varying vec4 vC;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,vU)*vC;}";
const RACE_SVS = "attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,.9999,1.);}";
// ท้องฟ้า: ไล่สี 3 ชั้นจากเส้นขอบฟ้า + ดวงอาทิตย์/จันทร์ + ดาว + แสงเหนือ (uX = ดาว, แสงเหนือ, เวลา, สัดส่วนจอ; uH = เส้นขอบฟ้า, มาตราส่วน, เลื่อนตามโค้ง)
const RACE_SFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vP;uniform vec3 uTop,uMid,uHor,uSunC;uniform vec4 uSunP,uX;uniform vec3 uH;
float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*4375.5);}
void main(){float e=(vP.y-uH.x)*uH.y;vec3 c=mix(uHor,uMid,smoothstep(0.,.34,e));c=mix(c,uTop,smoothstep(.22,1.05,e));
vec2 p=vec2(vP.x*uX.w*uH.y-uH.z,e);
if(uX.y>0.){float w=sin(p.x*2.1+uX.z*.23)*.10+sin(p.x*5.3-uX.z*.17)*.045;float b=e-.42-w;
float a=smoothstep(0.,.05,b)*exp(-max(b,0.)*4.2)*(.62+.38*sin(p.x*19.+w*50.+uX.z*.5));
c+=uX.y*a*mix(vec3(.10,.95,.55),vec3(.55,.25,.95),clamp(b*2.3,0.,1.));}
if(uX.x>0.){vec2 g=p*38.,q=floor(g);float s=h(q);vec2 d=fract(g)-.5-(vec2(h(q+3.),h(q+7.))-.5)*.6;
c+=uX.x*step(.90,s)*smoothstep(.13*(s-.6),0.,length(d))*smoothstep(.02,.3,e)*(.7+.3*sin(uX.z*2.+s*90.));}
float d=length(p-uSunP.xy);c+=uSunC*(uSunP.w*exp(-d*d*9.)+.35*uSunP.w*exp(-d*3.));c=mix(c,uSunC+.12,smoothstep(uSunP.z,uSunP.z*.93,d));
gl_FragColor=vec4(c,1.);}`;

// ลายของอนุภาคในชีตเดียว 8 ช่อง: จุดนุ่ม, แผ่นกลม, ดาว, เส้นพุ่ง, ควัน, วงแหวน, เงารถ, ม่านแสงในประตู
const RQC = { soft: 0, disc: 1, star: 2, streak: 3, smoke: 4, ring: 5, shadow: 6, veil: 7 };
function raceFxSheet() {
  const n = 64, cv = document.createElement("canvas");
  cv.width = n * 8; cv.height = n;
  const c = cv.getContext("2d");
  const cell = (i, fn) => { c.save(); c.beginPath(); c.rect(i * n, 0, n, n); c.clip(); c.translate(i * n + n / 2, n / 2); fn(); c.restore(); };
  const rad = (r, stops) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`)); c.fillStyle = g; c.fillRect(-n / 2, -n / 2, n, n); };
  cell(0, () => rad(31, [[0, 1], [0.35, 0.55], [1, 0]]));
  cell(1, () => { c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 0, 27, 0, 7); c.fill(); });
  cell(2, () => { c.fillStyle = "#fff"; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 12 : 28; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
  cell(3, () => { const g = c.createLinearGradient(0, -30, 0, 30); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 9, 30, 0, 0, 7); c.fill(); });
  cell(4, () => { for (const [x, y, r] of [[-8, 5, 17], [9, 7, 16], [0, -8, 19], [0, 3, 17]]) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-n / 2, -n / 2, n, n); } });
  cell(5, () => { c.strokeStyle = "#fff"; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 25, 0, 7); c.stroke(); });
  cell(6, () => { c.filter = "none"; for (let i = 0; i < 12; i++) { const r = 30 - i * 1.5; c.fillStyle = "rgba(255,255,255,.13)"; c.beginPath(); c.moveTo(-r + 10, -r); c.arcTo(r, -r, r, r, 12); c.arcTo(r, r, -r, r, 12); c.arcTo(-r, r, -r, -r, 12); c.arcTo(-r, -r, r, -r, 12); c.fill(); } });
  cell(7, () => { const g = c.createLinearGradient(0, 32, 0, -32); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(0.5, "rgba(255,255,255,.28)"); g.addColorStop(1, "rgba(255,255,255,.55)"); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); c.fillStyle = "rgba(255,255,255,.28)"; for (let i = 0; i < 4; i++) c.fillRect(-32, -30 + i * 16, 64, 5); });
  return cv;
}

function raceRenderer(canvas) {
  const opts = { alpha: false, antialias: true, powerPreference: "high-performance", desynchronized: false };
  const gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts);
  if (!gl) return null;
  const MAXQ = 640, STRIDE = 24;                       // quad: ตำแหน่ง 12 + uv 8 + สี 4 ไบต์
  const qBuf = new ArrayBuffer(MAXQ * 4 * STRIDE), qF = new Float32Array(qBuf), qB = new Uint8Array(qBuf);
  let P = {}, up = new Map(), labels = new Map(), fxTex, qvb, qib, svb, lost = false;

  function program(vs, fs, def = "") {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t);
      gl.shaderSource(s, def + src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("shader: " + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    ["aP", "aC", "aN", "aU"].forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    const o = { p };
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; o[n] = gl.getUniformLocation(p, n); }
    return o;
  }
  function texture(src, mip) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return t;
  }
  function init() {
    lost = false; up = new Map(); labels = new Map();
    P = { world: program(RACE_VS, RACE_FS), lit: program(RACE_VS, RACE_FS, "#define LIT\n"), quad: program(RACE_QVS, RACE_QFS), sky: program(RACE_SVS, RACE_SFS) };
    fxTex = texture(raceFxSheet());
    qvb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qvb); gl.bufferData(gl.ARRAY_BUFFER, qBuf.byteLength, gl.DYNAMIC_DRAW);
    const ix = new Uint16Array(MAXQ * 6);
    for (let i = 0; i < MAXQ; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    qib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, qib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    svb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, svb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);      // สีคูณ alpha มาแล้ว: alpha 0 = แสงแบบบวก, 1 = ทึบ
  }
  init();
  // แอปถูกพับนาน ๆ GPU อาจล้างของทั้งหมด → สร้างใหม่จากข้อมูลที่ยังอยู่ในแรม (โมเดลอัปโหลดใหม่เองตอนวาด)
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener("webglcontextrestored", init);

  let vp, eye = [0, 0, 0], env = null, bend = [0, 0], cam = null, cur = null, qn = 0, draws = 0;
  const right = [1, 0, 0], upv = [0, 1, 0];

  function use(p) {
    if (cur === p) return;
    cur = p;
    gl.useProgram(p.p);
    if (p.uVP) { gl.uniformMatrix4fv(p.uVP, false, vp); gl.uniform3fv(p.uEye, eye); gl.uniform2fv(p.uBend, bend); }
    if (p.uFogR) { gl.uniform3fv(p.uFog, env.fog); gl.uniform2f(p.uFogR, env.near, 1 / (env.far - env.near)); }
    if (p.uSun) { gl.uniform3fv(p.uSun, env.sun); gl.uniform3fv(p.uSunC, env.sunC); gl.uniform3fv(p.uSky, env.sky); gl.uniform3fv(p.uGnd, env.gnd); }
  }
  function buffers(m) {
    let b = up.get(m);
    if (!b) {
      up.set(m, b = { v: gl.createBuffer(), i: gl.createBuffer() });
      gl.bindBuffer(gl.ARRAY_BUFFER, b.v); gl.bufferData(gl.ARRAY_BUFFER, m.vb, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ib, gl.STATIC_DRAW);
    } else { gl.bindBuffer(gl.ARRAY_BUFFER, b.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); }
  }

  const G = {
    gl,
    get lost() { return lost; },
    get draws() { return draws; },
    // c = { x, y, z, yaw, pitch, roll, fov }; e = { fog, near, far, sun, sunC, sky, gnd, … }; b = [โค้ง, เนิน]
    begin(c, e, b, w, h) {
      cam = c; env = e; bend = b; eye = [c.x, c.y, c.z]; cur = null; qn = 0; draws = 0;
      const V = RM.trs(c.x, c.y, c.z, c.yaw, c.pitch, c.roll);
      for (let i = 0; i < 3; i++) { right[i] = V[i]; upv[i] = V[i + 4]; }
      const I = new Float32Array(16);                  // กลับเมทริกซ์กล้อง (หมุนล้วน)
      for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) I[j * 4 + i] = V[i * 4 + j]; I[12 + i] = -(V[i * 4] * c.x + V[i * 4 + 1] * c.y + V[i * 4 + 2] * c.z); }
      I[15] = 1;
      vp = RM.mul(RM.persp(c.fov, w / h, 0.3, 900), I);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    },
    // o = { paint: [r,g,b], flash: 0–1 (ขาววาบ), brake: ไฟท้ายสว่างขึ้น, fog: false = ไม่มีหมอก, flat: true = ไม่โค้งตามถนน (ฉากไกล) }
    draw(m, M, o) {
      const p = m.lit ? P.lit : P.world;
      use(p);
      if (o && (o.fog === false || o.flat)) { gl.uniform2f(p.uFogR, 1e5, 0); if (o.flat) gl.uniform2f(p.uBend, 0, 0); cur = null; }
      gl.uniformMatrix4fv(p.uM, false, M);
      gl.uniform3fv(p.uS, m.s); gl.uniform3fv(p.uO, m.o);
      buffers(m);
      const st = m.lit ? 16 : 12;
      gl.vertexAttribPointer(0, 4, gl.SHORT, true, st, 0);
      gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, st, st - 4);
      if (m.lit) {
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, st, 8);
        gl.uniform3fv(p.uPaint, (o && o.paint) || [1, 1, 1]);
        gl.uniform2f(p.uFx, (o && o.flash) || 0, (o && o.brake) || 0);
      }
      gl.drawElements(gl.TRIANGLES, m.ic, gl.UNSIGNED_SHORT, 0);
      if (m.lit) gl.disableVertexAttribArray(2);
      draws++;
    },
    sky(t, turn) {
      const p = P.sky, e = env, tf = Math.tan(cam.fov / 2), a = gl.drawingBufferWidth / gl.drawingBufferHeight;
      cur = null; gl.useProgram(p.p);
      gl.uniform3fv(p.uTop, e.top); gl.uniform3fv(p.uMid, e.mid); gl.uniform3fv(p.uHor, e.fog);
      gl.uniform3fv(p.uSunC, e.discC); gl.uniform4fv(p.uSunP, e.disc);
      gl.uniform4f(p.uX, e.stars, e.aurora, t, a);
      gl.uniform3f(p.uH, -Math.tan(cam.pitch) / tf + bend[1] * 260 / tf, tf, turn);
      gl.bindBuffer(gl.ARRAY_BUFFER, svb); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disableVertexAttribArray(1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enableVertexAttribArray(1);
      draws++;
    },
    // quad จากจุดกลาง + แกน a (ครึ่งกว้าง) + แกน b (ครึ่งสูง); ลาย = RQC, สี 0–1, add = 1 คือแสงแบบบวก
    quad(x, y, z, ax, ay, az, bx, by, bz, cell, r, g, b, al, add = 0) {
      if (qn >= MAXQ || al <= 0.004) return;
      const u0 = cell / 8 + 0.002, u1 = (cell + 1) / 8 - 0.002;
      G.corner(x - ax - bx, y - ay - by, z - az - bz, u0, 1); G.corner(x + ax - bx, y + ay - by, z + az - bz, u1, 1);
      G.corner(x + ax + bx, y + ay + by, z + az + bz, u1, 0); G.corner(x - ax + bx, y - ay + by, z - az + bz, u0, 0);
      const k = al * 255, i = (qn * 4) * STRIDE + 20;
      for (let j = 0; j < 4; j++) { const q = i + j * STRIDE; qB[q] = r * k; qB[q + 1] = g * k; qB[q + 2] = b * k; qB[q + 3] = k * (1 - add); }
      qn++; ci = 0;
    },
    corner(x, y, z, u, v) { const i = (qn * 4 + ci++) * 6; qF[i] = x; qF[i + 1] = y; qF[i + 2] = z; qF[i + 3] = u; qF[i + 4] = v; },
    // อนุภาคหันหน้าเข้ากล้อง ขนาด s หมุน rot
    puff(x, y, z, s, rot, cell, r, g, b, al, add) {
      const c = Math.cos(rot) * s, n = Math.sin(rot) * s;
      G.quad(x, y, z, right[0] * c + upv[0] * n, right[1] * c + upv[1] * n, right[2] * c + upv[2] * n,
        upv[0] * c - right[0] * n, upv[1] * c - right[1] * n, upv[2] * c - right[2] * n, cell, r, g, b, al, add);
    },
    // แผ่นราบบนพื้น (เงารถ)
    decal(x, z, hw, hl, yaw, cell, r, g, b, al, add, y = 0.03) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      G.quad(x, y, z, c * hw, 0, -s * hw, -s * hl, 0, -c * hl, cell, r, g, b, al, add);
    },
    flush(tex = fxTex, depth = true) {
      if (!qn) return;
      use(P.quad);
      gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      if (!depth) gl.disable(gl.DEPTH_TEST);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, qvb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(qBuf, 0, qn * 4 * STRIDE));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, qib);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
      gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, STRIDE, 20);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, STRIDE, 12);
      gl.drawElements(gl.TRIANGLES, qn * 6, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(3);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
      qn = 0; draws++;
    },
    // ป้ายตัวหนังสือ: canvas หนึ่งใบต่อชื่อ (อัปโหลดใหม่เมื่อ ver เปลี่ยน) วาดเป็นแผ่นตั้งกว้าง w สูง h กลางที่ x, y, z
    // ขนาด canvas ต้องเป็นเลขยกกำลังสอง (WebGL 1 + mipmap ไม่งั้นได้ป้ายดำ) — ใช้แค่ส่วนบน vh ของความสูง
    label(key, cv, ver, x, y, z, w, h, vh = 1) {
      let t = labels.get(key);
      if (!t || t.ver !== ver) {
        if (t) gl.deleteTexture(t.t);
        labels.set(key, t = { t: texture(cv, true), ver });
      }
      G.flush();
      const c = [[-1, -1, 0, vh], [1, -1, 1, vh], [1, 1, 1, 0], [-1, 1, 0, 0]];
      for (const [a, b, u, v] of c) G.corner(x + a * w / 2, y + b * h / 2, z, u, v);
      for (let j = 0; j < 4; j++) qB.fill(255, j * STRIDE + 20, j * STRIDE + 24);
      qn = 1; ci = 0;
      G.flush(t.t);
    },
    // จุดในฉาก → พิกัดจอ [x, y] (0–1 จากซ้ายบน), null = อยู่หลังกล้อง
    project(x, y, z) {
      const d = Math.max(0, eye[2] - z);
      x += bend[0] * d * d; y += bend[1] * d * d;
      const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      if (w <= 0.1) return null;
      return [((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w + 1) / 2, (1 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w) / 2];
    },
    has: (m) => up.has(m),
    warm(m) { if (!lost) buffers(m); },               // ส่งโมเดลเข้า GPU ไว้ก่อนใช้
    // ทิ้งโมเดลที่เลิกใช้ออกจาก GPU
    drop(meshes) { for (const m of meshes) { const b = up.get(m); if (b) { gl.deleteBuffer(b.v); gl.deleteBuffer(b.i); up.delete(m); } } },
  };
  let ci = 0;
  return G;
}
