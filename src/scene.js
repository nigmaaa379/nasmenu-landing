// 3D-касса печатает пример смены. Без WebGL остаётся HTML-чек из разметки.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, PlaneGeometry, BoxGeometry, CylinderGeometry,
  DirectionalLight, HemisphereLight, CanvasTexture, SRGBColorSpace, PCFShadowMap,
  DoubleSide, Color, Vector3, Vector4,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const C = { paper: '#F5F6F3', ink: '#17181C', soft: '#50545C', pink: '#FF4F8B', housing: '#222429', ground: '#2443E3' };

const EXAMPLES = [
  {
    role: 'Сборщик заказов · склад', place: 'Симферополь, ул. Киевская, 1', when: 'Вт 02.06 · 09:00–17:00', dur: '8 ч',
    rows: [['Запись в боте', '01.06 18:40'], ['Напоминание', '07:00'], ['Я на месте · 128 м', '08:52', 1], ['Смена завершена', '17:04', 1], ['Подтверждено компанией', '17:10', 1]],
    total: '2 500 ₽',
  },
  {
    role: 'Официант · кафе', place: 'Ялта, набережная', when: 'Сб 06.06 · 11:00–19:00', dur: '8 ч',
    rows: [['Запись в боте', '04.06 21:15'], ['Напоминание', '09:00'], ['Я на месте · 64 м', '10:48', 1], ['Смена завершена', '19:05', 1], ['Подтверждено компанией', '19:20', 1]],
    total: '2 800 ₽',
  },
  {
    role: 'Разнорабочий · стройка', place: 'Донецк, Ворошиловский р-н', when: 'Пн 08.06 · 08:00–16:00', dur: '8 ч',
    rows: [['Запись в боте', '06.06 12:02'], ['Напоминание', '06:00'], ['Отметка по коду', '07:55', 1], ['Смена завершена', '16:03', 1], ['Подтверждено компанией', '16:30', 1]],
    total: '3 200 ₽',
  },
];

const TW = 1024;          // ширина текстуры чека, px
const TH = 1250;          // высота текстуры, px
const M = 64;             // поля
const PAPER_W = 2.0;      // ширина ленты в сцене
const PX = TW / PAPER_W;  // px на единицу сцены
const PAPER_L = TH / PX;  // длина чека
const SLOT = new Vector3(0, 1.0, 0.32);
const PRINT_S = 1.9, MARK_S = 0.55, HOLD_S = 6.2, TEAR_S = 0.9;

const FONT = '"Martian Mono", ui-monospace, monospace';

/* ---------- текстура чека ---------- */
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
const SLIP = 'M7 2h10a3 3 0 0 1 3 3v16.5l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5V5a3 3 0 0 1 3-3z';
function drawMark(g, x, y, s, fill, check) {
  g.save(); g.translate(x, y); g.scale(s / 24, s / 24);
  g.fillStyle = fill; g.fill(new Path2D(SLIP));
  g.strokeStyle = check; g.lineWidth = 2.5; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke(new Path2D('M8.3 11.3l2.6 2.6 4.9-5.2'));
  g.restore();
}
function drawWordmark(g, x, y, size, color) {
  g.save(); g.fillStyle = color; g.translate(x, y);
  g.font = `300 ${size}px ${FONT}`; const a = g.measureText('на').width;
  g.fillText('на', 0, 0);
  g.font = `800 ${size}px ${FONT}`; g.fillText('смену', a - size * 0.04, 0);
  const b = g.measureText('смену').width;
  g.restore();
  return a + b - size * 0.04;
}
function wordmarkWidth(g, size) {
  g.save(); g.font = `300 ${size}px ${FONT}`; const a = g.measureText('на').width;
  g.font = `800 ${size}px ${FONT}`; const b = g.measureText('смену').width; g.restore();
  return a + b - size * 0.04;
}
function drawTick(g, x, y, s) {
  g.save(); g.strokeStyle = C.ink; g.lineWidth = s * 0.15; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y + s * 0.5); g.lineTo(x + s * 0.36, y + s * 0.84); g.lineTo(x + s, y + s * 0.1); g.stroke(); g.restore();
}

function ticketCanvas(ex) {
  const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
  const g = cv.getContext('2d');
  g.fillStyle = C.paper; g.fillRect(0, 0, TW, TH);

  const text = (s, x, y, o = {}) => {
    const { w = 400, size = 40, sx = 0.88, align = 'left', color = C.ink, max = TW - 2 * M } = o;
    g.save(); g.font = `${w} ${size}px ${FONT}`; g.fillStyle = color;
    const raw = g.measureText(s).width;
    const k = Math.min(sx, max / raw);
    const width = raw * k;
    const ox = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    g.translate(ox, y); g.scale(k, 1); g.fillText(s, 0, 0); g.restore();
    return width;
  };
  const dots = (x0, x1, y) => {
    g.fillStyle = 'rgba(23,24,28,.36)';
    for (let x = x0; x <= x1; x += 13) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); }
  };
  const rule = (y, dash, width = 4, alpha = 0.8) => {
    g.save(); g.strokeStyle = `rgba(23,24,28,${alpha})`; g.lineWidth = width; g.setLineDash(dash || []);
    g.beginPath(); g.moveTo(M, y); g.lineTo(TW - M, y); g.stroke(); g.restore();
  };
  const row = (label, value, y, tick) => {
    const right = TW - M - 52;
    const lw = text(label, M, y, { size: 40 });
    const vw = text(value, right, y, { size: 40, align: 'right', w: 500 });
    dots(M + lw + 18, right - vw - 18, y - 10);
    if (tick) drawTick(g, TW - M - 36, y - 32, 36);
  };

  // логотип: термопечать в один цвет
  const nameW = wordmarkWidth(g, 64);
  const lx = (TW - (64 + 18 + nameW)) / 2;
  drawMark(g, lx, 60, 64, C.ink, C.paper);
  drawWordmark(g, lx + 82, 112, 64, C.ink);
  text('СМЕННАЯ ПОДРАБОТКА · БОТ В TELEGRAM', TW / 2, 172, { size: 26, align: 'center', color: C.soft });
  rule(220, [22, 14], 4, 0.7);

  // «Пример смены» между двойными линиями
  const tw = text('ПРИМЕР СМЕНЫ', TW / 2, 300, { w: 800, size: 40, sx: 0.78, align: 'center' });
  g.fillStyle = C.ink;
  for (const yy of [281, 291]) { g.fillRect(M, yy - 1.5, (TW - tw) / 2 - M - 22, 3.5); g.fillRect((TW + tw) / 2 + 22, yy - 1.5, (TW - tw) / 2 - M - 22, 3.5); }

  text(ex.role, M, 392, { w: 700, size: 52, sx: 0.84 });
  text(ex.place, M, 448, { size: 36, color: C.soft });
  row(ex.when, ex.dur, 512);
  rule(560, [10, 10], 3, 0.45);
  ex.rows.forEach((r, i) => row(r[0], r[1], 628 + i * 66, r[2]));
  g.fillStyle = C.ink; g.fillRect(M, 940, TW - 2 * M, 4); g.fillRect(M, 952, TW - 2 * M, 4);

  text('К ВЫПЛАТЕ', M, 1056, { w: 800, size: 104, sx: 0.74 });
  text(ex.total, TW - M, 1056, { w: 800, size: 104, sx: 0.74, align: 'right' });
  text('СБП · на номер из профиля', M, 1122, { size: 32, color: C.soft });
  text('Пример. Оплату и время задаёт работодатель.', M, 1176, { size: 26, color: C.soft });

  // оторванный край сверху
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  for (let x = 0; x < TW; x += 32) { g.moveTo(x, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, 15); g.closePath(); }
  g.fill();
  g.globalCompositeOperation = 'source-over';
  return cv;
}
// прямоугольник маркера в uv: x0, y0, x1, y1
const HL = new Vector4((M - 14) / TW, 1 - 1074 / TH, (TW - M + 14) / TW, 1 - 974 / TH);

/* ---------- лента ---------- */
const SX = 10, SY = 84;
const MAP_CHUNK = /* glsl */`
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  if ( !gl_FrontFacing ) sampledDiffuseColor.rgb = uPaper;
  float hx1 = mix( uHL.x, uHL.z, uHLp );
  float wob = sin( vMapUv.x * 83.0 ) * 0.0012 + sin( vMapUv.x * 21.0 + 1.3 ) * 0.0022;
  float mx = smoothstep( uHL.x, uHL.x + 0.008, vMapUv.x ) * ( 1.0 - smoothstep( hx1 - 0.01, hx1, vMapUv.x ) );
  float my = smoothstep( uHL.y + wob, uHL.y + wob + 0.004, vMapUv.y ) * ( 1.0 - smoothstep( uHL.w - wob - 0.004, uHL.w - wob, vMapUv.y ) );
  float hm = mx * my * step( 0.001, uHLp ) * ( gl_FrontFacing ? 1.0 : 0.0 );
  sampledDiffuseColor.rgb *= mix( vec3( 1.0 ), uPink, hm * ( 0.9 + 0.1 * sin( vMapUv.x * 40.0 ) ) );
  diffuseColor *= sampledDiffuseColor;
#endif
`;

class Paper {
  constructor() {
    const n = (SX + 1) * (SY + 1);
    this.pos = new Float32Array(n * 3);
    this.uv = new Float32Array(n * 2);
    const idx = [];
    for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) {
      const a = j * (SX + 1) + i, b = a + 1, d = a + SX + 1, c = d + 1;
      idx.push(a, b, d, b, c, d);
    }
    this.geo = new BufferGeometry();
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new BufferAttribute(this.uv, 2));
    this.geo.setIndex(idx);
    this.u = { uPaper: { value: new Color(C.paper) }, uPink: { value: new Color(C.pink) }, uHL: { value: HL }, uHLp: { value: 0 } };
    this.mat = new MeshStandardMaterial({ side: DoubleSide, shadowSide: DoubleSide, roughness: 0.9, metalness: 0, alphaTest: 0.5 });
    this.mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.fragmentShader = 'uniform vec3 uPaper;\nuniform vec3 uPink;\nuniform vec4 uHL;\nuniform float uHLp;\n'
        + sh.fragmentShader.replace('#include <map_fragment>', MAP_CHUNK);
    };
    this.mesh = new Mesh(this.geo, this.mat);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.mesh.position.copy(SLOT);
    this.len = 0;
  }
  setTexture(tex) { this.mat.map = tex; this.mat.needsUpdate = true; }
  shape(len, t, amp) {
    const { pos, uv } = this;
    const L = PAPER_L, ds = Math.max(len, 1e-4) / SY;
    let y = -0.08, z = 0;
    let th = -0.05 + 0.04 * (len / L);
    for (let j = 0; j <= SY; j++) {
      const s = j * ds, c = len - s, f = len > 0 ? s / len : 0;
      const thj = th + amp * 0.035 * Math.sin(t * 1.15 + f * 1.9) * f;
      const tw = amp * 0.06 * Math.sin(t * 0.73 + 0.6) * f;
      const nY = -Math.sin(thj), nZ = Math.cos(thj);
      const cw = Math.cos(tw), sw = Math.sin(tw);
      for (let i = 0; i <= SX; i++) {
        const uu = i / SX, xc = (uu - 0.5) * PAPER_W;
        const cup = 0.05 * ((uu - 0.5) * 2) ** 2 * Math.min(1, s / 0.5);
        const k = j * (SX + 1) + i;
        pos[k * 3] = xc * cw;
        pos[k * 3 + 1] = y - cup * nY;
        pos[k * 3 + 2] = z + xc * sw - cup * nZ;
        uv[k * 2] = uu; uv[k * 2 + 1] = 1 - c / L;
      }
      th += 0.42 * Math.exp(-Math.max(c, 0) / 0.8) * ds;
      y += Math.cos(thj) * ds; z += Math.sin(thj) * ds;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.uv.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/* ---------- касса ---------- */
function labelTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  drawMark(g, 10, 26, 76, C.pink, C.ink);
  drawWordmark(g, 104, 88, 64, '#E9EAE6');
  const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; return t;
}
function buildPrinter() {
  const g = new Group();
  const body = new Mesh(new RoundedBoxGeometry(2.9, 1.0, 2.1, 5, 0.17), new MeshStandardMaterial({ color: C.housing, roughness: 0.48, metalness: 0.15 }));
  body.position.set(0, 0.5, 0); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const seam = new Mesh(new BoxGeometry(2.62, 0.012, 0.02), new MeshStandardMaterial({ color: '#0B0C0F', roughness: 0.8 }));
  seam.position.set(0, 1.002, -0.55); g.add(seam);
  const slot = new Mesh(new BoxGeometry(2.24, 0.02, 0.09), new MeshStandardMaterial({ color: '#050506', roughness: 1 }));
  slot.position.set(0, 1.0, SLOT.z); g.add(slot);
  const bar = new Mesh(new BoxGeometry(2.32, 0.06, 0.05), new MeshStandardMaterial({ color: '#8E939B', roughness: 0.35, metalness: 0.7 }));
  bar.position.set(0, 1.02, SLOT.z + 0.1); bar.castShadow = true; g.add(bar);
  const label = new Mesh(new PlaneGeometry(1.2, 0.3), new MeshBasicMaterial({ map: labelTexture(), transparent: true }));
  label.position.set(-0.62, 0.5, 1.051); g.add(label);
  const btn = new Mesh(new RoundedBoxGeometry(0.34, 0.14, 0.08, 3, 0.03), new MeshStandardMaterial({ color: '#383B43', roughness: 0.6 }));
  btn.position.set(0.72, 0.5, 1.05); g.add(btn);
  const ledMat = new MeshStandardMaterial({ color: '#3B1222', emissive: new Color(C.pink), emissiveIntensity: 0.5, roughness: 0.3 });
  const led = new Mesh(new CylinderGeometry(0.055, 0.055, 0.04, 24), ledMat);
  led.rotation.x = Math.PI / 2; led.position.set(1.12, 0.5, 1.055); g.add(led);
  return { group: g, ledMat };
}

/* ---------- запуск ---------- */
async function boot(stage) {
  const box = stage.querySelector('.stage__box');
  const canvas = stage.querySelector('canvas');
  const nextBtn = stage.querySelector('[data-next]');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.outputColorSpace = SRGBColorSpace;
  stage.classList.add('is-3d');

  if (document.fonts && document.fonts.load) {
    const sample = 'НаСмену Telegram 0123456789 ₽ ·';
    await Promise.all([300, 400, 700, 800].map((w) => document.fonts.load(`${w} 40px "Martian Mono"`, sample))).catch(() => {});
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  scene.add(new HemisphereLight('#FFFFFF', '#8E9CEB', 1.7));
  const fill = new DirectionalLight('#FFFFFF', 0.9);
  fill.position.set(1.5, 2.5, 8); scene.add(fill);
  const key = new DirectionalLight('#FFFFFF', 3.0);
  key.position.set(-3.2, 6.5, 5.5); key.castShadow = true;
  const small = window.innerWidth < 700;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3, near: 1, far: 20 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  scene.add(key);

  const rig = new Group(); scene.add(rig);
  const printer = buildPrinter(); rig.add(printer.group);
  const floor = new Mesh(new PlaneGeometry(16, 16), new ShadowMaterial({ color: '#0A1458', opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; rig.add(floor);

  const aniso = renderer.capabilities.getMaxAnisotropy();
  const textures = EXAMPLES.map(() => null);
  const tex = (i) => {
    if (!textures[i]) {
      const t = new CanvasTexture(ticketCanvas(EXAMPLES[i]));
      t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, aniso);
      textures[i] = t;
    }
    return textures[i];
  };
  const papers = [new Paper(), new Paper()];
  papers.forEach((p) => rig.add(p.mesh));

  let ex = 0, active = papers[0], flying = papers[1];
  active.setTexture(tex(0)); flying.mesh.visible = false;
  let state = 'wait', st = 0, time = 0, queued = false, flyT = -1, jolt = 0, seen = false;

  const view = { target: new Vector3(), dist: 10 };
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  function fit() {
    const w = box.clientWidth || 1, h = box.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const narrow = w < 560;
    const y0 = narrow ? -0.04 : -0.12, y1 = 3.62, hw = narrow ? 1.52 : 1.75;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    view.dist = Math.max((y1 - y0) / 2 / tan, hw / (tan * camera.aspect)) * 1.04 + 0.6;
    view.target.set(0, (y0 + y1) / 2, 0.3);
  }

  function heroProgress() {
    const r = stage.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
  }

  function setState(s) { state = s; st = 0; }
  function tear() {
    if (state !== 'hold' && state !== 'mark') { queued = true; return; }
    queued = false;
    [active, flying] = [flying, active];
    flyT = 0; jolt = 1;
    ex = (ex + 1) % EXAMPLES.length;
    active.setTexture(tex(ex)); active.u.uHLp.value = 0; active.len = 0; active.mesh.visible = true;
    active.mesh.position.copy(SLOT); active.mesh.rotation.set(0, 0, 0);
    if (reduce.matches) { flyT = -1; flying.mesh.visible = false; active.len = PAPER_L; active.u.uHLp.value = 1; setState('hold'); }
    else setState('gap');
    wake();
  }

  function step(dt) {
    const motion = reduce.matches ? 0 : 1;
    time += dt * motion; st += dt;
    if (state === 'wait') {
      if (!motion) { active.len = PAPER_L; active.u.uHLp.value = 1; setState('hold'); }
      else if (seen && st > 0.35) setState('print');
      else if (!seen) st = 0;
    }
    if (state === 'gap' && st > 0.32) setState('print');
    if (state === 'print') {
      const p = Math.min(1, st / PRINT_S);
      const e = p < 0.08 ? (p / 0.08) ** 2 * 0.04 : 0.04 + (p - 0.08) / 0.92 * 0.96; // разгон, затем ровная подача
      active.len = PAPER_L * e + 0.05 * Math.min(1, p * 4);
      if (p >= 1) setState('mark');
    }
    if (state === 'mark') {
      active.u.uHLp.value = Math.min(1, (st / MARK_S) ** 0.8);
      if (st >= MARK_S) { setState('hold'); if (queued) tear(); }
    }
    if (state === 'hold' && motion && st > HOLD_S) tear();

    // лента
    active.shape(Math.max(active.len, 0.001), time, motion);
    active.mesh.visible = active.len > 0.01;
    if (flyT >= 0) {
      flyT += dt / TEAR_S;
      const e = flyT * flyT;
      flying.mesh.position.set(SLOT.x - 0.9 * e, SLOT.y + 0.12 + 5.2 * e, SLOT.z + 0.7 * e);
      flying.mesh.rotation.set(-0.5 * e, 0.2 * e, 0.32 * e);
      if (flyT >= 1) { flyT = -1; flying.mesh.visible = false; }
    }

    // касса: дрожь при печати, толчок ножа, индикатор
    jolt = Math.max(0, jolt - dt * 4);
    const printing = state === 'print';
    printer.group.position.x = Math.sin(time * 70) * 0.006 * jolt;
    printer.group.position.y = printing ? Math.sin(time * 95) * 0.0035 : 0;
    printer.ledMat.emissiveIntensity = printing ? (Math.sin(time * 26) > 0 ? 2.2 : 0.5) : 0.9;

    // камера: параллакс от курсора и прокрутки
    const k = 1 - Math.exp(-dt * 4);
    look.x += (look.tx * motion - look.x) * k; look.y += (look.ty * motion - look.y) * k;
    const sp = heroProgress() * motion;
    rig.rotation.y = -0.16 + look.x * 0.22;
    const az = 0.06, el = 0.1 + look.y * 0.08 + sp * 0.12;
    const t = view.target;
    camera.position.set(t.x + view.dist * Math.sin(az) * Math.cos(el), t.y + view.dist * Math.sin(el) + sp * 0.4, t.z + view.dist * Math.cos(az) * Math.cos(el));
    camera.lookAt(t.x, t.y + sp * 0.4, t.z);
  }

  let raf = 0, last = 0, inView = true;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    renderer.render(scene, camera);
    const animating = !reduce.matches || state !== 'hold' || flyT >= 0;
    if (inView && !document.hidden && animating) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  fit();
  new ResizeObserver(() => { fit(); wake(); }).observe(box);
  if (!('IntersectionObserver' in window)) seen = true;
  else {
    new IntersectionObserver((es) => {
      inView = es[0].isIntersecting;
      if (es[0].intersectionRatio >= 0.3) seen = true;
      if (inView) wake();
    }, { threshold: [0, 0.3, 0.6] }).observe(box);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  window.addEventListener('scroll', () => { if (!reduce.matches) wake(); }, { passive: true });
  if (window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => {
      look.tx = (e.clientX / window.innerWidth) * 2 - 1;
      look.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }
  canvas.addEventListener('click', tear);
  if (nextBtn) { nextBtn.hidden = false; nextBtn.addEventListener('click', tear); }
  canvas.addEventListener('webglcontextlost', () => stage.classList.remove('is-3d'));
  if (reduce.addEventListener) reduce.addEventListener('change', wake);

  wake();
  requestAnimationFrame(() => stage.classList.add('is-ready'));
}

const stage = document.querySelector('[data-stage]');
if (stage) {
  boot(stage).catch(() => { stage.classList.remove('is-3d', 'is-ready'); });
}
