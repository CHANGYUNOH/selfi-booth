'use strict';

/* =========================================================
   크리스마스 셀프 포토부스
   흐름: 입구(home) → 촬영(shoot) → 결과/QR 전송(result)
   그림(캐릭터·샘플 사진)은 mascots.js, 함께 찍는 친구는 buddy.js, QR 은 qr.js
   ========================================================= */

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 설정 값 ---------- */

// 사진 모양. aspect = 한 컷의 가로/세로 비율
const LAYOUTS = {
// shape = 완성 사진의 모양 ('strip': 한 줄로 이은 띠 / 'grid': 2×2 엽서)
  strip: { name: '가로 4컷', aspect: 4 / 3, count: 4, shape: 'strip' },
  vstrip: { name: '세로 4컷', aspect: 3 / 4, count: 4, shape: 'strip' },
  grid: { name: '2×2 그리드', aspect: 3 / 4, count: 4, shape: 'grid' },
};

const FILTERS = [
  { id: 'none', name: '원본', css: 'none' },
  { id: 'soft', name: '뽀샤시', css: 'brightness(1.08) saturate(1.1) contrast(.94)' },
  { id: 'warm', name: '따뜻하게', css: 'sepia(.25) saturate(1.25) brightness(1.03)' },
  { id: 'bw', name: '흑백', css: 'grayscale(1) contrast(1.15)' },
  { id: 'vintage', name: '빈티지', css: 'sepia(.55) contrast(.95) brightness(1.05)' },
];

// 합성 기준 크기 (그리드 1200×1800, 스트립은 너비 600 기준으로 그린 뒤 2배로 키운다 — 가로 컷이면 1200×3600)
const SHEET_W = 1200;
const SHEET_H = 1800;
const STRIP_W = 600;
const STRIP_SCALE = 2;
const STRIP_MARGIN = 36; // 스트립의 바깥 여백
const STRIP_GAP = 18; // 컷 사이 간격
const STRIP_FOOT = 126; // 마지막 컷 아래, 문구가 들어가는 자리의 높이

/* ---------- 프레임(배경지) 그리기 ---------- */

function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintDots(base, dot) {
  return (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = dot;
    const step = 42;
    let row = 0;
    for (let y = step / 2; y < h + step; y += step, row++) {
      for (let x = row % 2 ? step : step / 2; x < w + step; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
}

function paintSnow(base) {
  return (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const r = rng(11);
    const n = Math.round((w * h) / 7000);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = r() * w;
      const y = r() * h;
      const size = 4 + r() * 9;
      if (i % 3 === 0) {
        // 여섯 갈래 눈꽃
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          ctx.moveTo(x - Math.cos(a) * size, y - Math.sin(a) * size);
          ctx.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
        }
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
}

function paintStars(base, color) {
  return (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const r = rng(23);
    const n = Math.round((w * h) / 9000);
    for (let i = 0; i < n; i++) {
      const x = r() * w;
      const y = r() * h;
      if (i % 2) drawStar(ctx, x, y, 7 + r() * 8, color, 0);
      else ell(ctx, x, y, 3 + r() * 3, 3 + r() * 3, '#ffffff', 0);
    }
  };
}

function paintGingham(base, color) {
  return (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.45;
    const band = 30;
    for (let x = 0; x < w; x += band * 2) ctx.fillRect(x, 0, band, h);
    for (let y = 0; y < h; y += band * 2) ctx.fillRect(0, y, w, band);
    ctx.globalAlpha = 1;
  };
}

function paintStripes(base, a, b) {
  return (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 4);
    const d = Math.hypot(w, h);
    for (let x = -d; x < d; x += 96) {
      ctx.fillStyle = a;
      ctx.fillRect(x, -d, 40, d * 2);
      ctx.fillStyle = b;
      ctx.fillRect(x + 58, -d, 12, d * 2);
    }
    ctx.restore();
  };
}

// mat = 사진 테두리 색, text = 문구 색
const THEMES = [
  { id: 'strawberry', name: '딸기우유', paint: paintDots('#ffdfe6', '#ffffff'), mat: '#ffffff', text: INK },
  { id: 'mint', name: '민트 눈꽃', paint: paintSnow('#cdeedd'), mat: '#ffffff', text: INK },
  { id: 'sky', name: '하늘 별', paint: paintStars('#d6e8fa', '#fff0a8'), mat: '#ffffff', text: INK },
  { id: 'cream', name: '크림 체크', paint: paintGingham('#fff8ea', '#ffc9d3'), mat: '#ffffff', text: INK },
  { id: 'candy', name: '캔디 스트라이프', paint: paintStripes('#fffaf4', '#ffd3dc', '#cdeedd'), mat: '#ffffff', text: INK },
  { id: 'cocoa', name: '코코아', paint: paintDots('#8a6350', '#a07866'), mat: '#fff8ea', text: '#fff8ea' },
];

/* ---------- 상태 ---------- */

const STORE_KEY = 'selfie-booth-settings';
const SAVED_FIELDS = ['layout', 'countdown', 'mirror', 'deviceId', 'theme', 'filter', 'caption', 'showDate', 'muted', 'buddy'];

const state = {
  layout: 'strip',
  countdown: 3,
  mirror: true,
  deviceId: '',
  theme: 'strawberry',
  filter: 'none',
  caption: 'Merry Christmas',
  showDate: true,
  muted: false,
  buddy: 'mix', // 함께 찍는 친구: 'mix'(컷마다 다르게) | 'none' | 스티커 번호
  shots: [], // 컷별 canvas
  retakeIndex: null, // 한 컷만 다시 찍을 때 그 번호
  demo: false, // 카메라가 없어 샘플 사진으로 진행 중
  busy: false,
  screen: 'home',
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    for (const k of SAVED_FIELDS) if (k in saved) state[k] = saved[k];
  } catch (e) {
    console.warn('설정을 불러오지 못했습니다', e);
  }
  if (!LAYOUTS[state.layout]) state.layout = 'strip';
  if (!THEMES.some((t) => t.id === state.theme)) state.theme = 'strawberry';
  if (!FILTERS.some((f) => f.id === state.filter)) state.filter = 'none';
  if (![3, 5, 10].includes(state.countdown)) state.countdown = 3;
  if (typeof state.caption !== 'string') state.caption = 'Merry Christmas';
  const pickedOne = Number.isInteger(state.buddy) && state.buddy >= 0;
  if (state.buddy !== 'none' && !pickedOne) state.buddy = 'mix'; // 예전 형식(여러 명·컷별 배치)도 골고루로 읽는다
}

function saveSettings() {
  const out = {};
  for (const k of SAVED_FIELDS) out[k] = state[k];
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(out));
  } catch (e) {
    console.warn('설정을 저장하지 못했습니다', e);
  }
}

const layout = () => LAYOUTS[state.layout];
const theme = () => THEMES.find((t) => t.id === state.theme);
const filterCss = () => FILTERS.find((f) => f.id === state.filter).css;

/* ---------- 공통 UI ---------- */

let toastTimer = 0;
function toast(msg, ms = 3500) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}

function showScreen(name) {
  state.screen = name;
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === 'screen-' + name);
  fitScreen();
}

// 지금 화면의 내용(.fit)을 창 크기에 꽉 차게 확대/축소한다 → 어떤 해상도에서도 스크롤이 생기지 않는다
// 휴대폰(세로)에서는 가로 390px 기준 배치(style.css 의 같은 미디어 쿼리)를 쓰고,
// 그 기준으로 환산한 화면 높이를 --fit-h 로 넘겨 사진·카메라 영역이 남는 높이를 채우게 한다.
const MOBILE = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
const MOBILE_W = 390;

function fitScreen() {
  const el = document.querySelector('.screen.active .fit');
  if (!el) return;
  if (state.screen === 'shoot') {
    el.style.transform = ''; // 촬영 화면은 카메라가 창을 가득 채우도록 CSS 가 직접 크기를 잡는다
    return;
  }
  if (MOBILE.matches) {
    const scale = window.innerWidth / MOBILE_W;
    document.documentElement.style.setProperty('--fit-h', Math.floor(window.innerHeight / scale) + 'px');
    el.style.transform = `scale(${scale})`;
    return;
  }
  const w = el.offsetWidth; // transform 의 영향을 받지 않는 원래 크기
  const h = el.offsetHeight;
  if (!w || !h) return;
  const scale = Math.min(window.innerWidth / w, window.innerHeight / h);
  el.style.transform = `scale(${scale})`;
}

function applyAspect() {
  document.documentElement.style.setProperty('--ar', String(layout().aspect));
  document.documentElement.dataset.layout = layout().shape; // 휴대폰 결과 화면 배치가 사진 모양(띠/엽서)에 따라 달라진다
}

/* ---------- 내 스티커 이미지 ----------
   assets/stickers 폴더에 넣은 이미지(png/jpg/webp)가 있으면 기본 캐릭터 대신
   입구 장식과 프레임 문구 양옆에 쓴다. 폴더가 비어 있으면 기본 캐릭터를 그린다. */

let stickers = []; // 불러온 Image 목록
let cutouts = []; // 배경을 투명하게 따낸 스티커 — 사진 컷 구석에 함께 찍히는 친구
let currentCut = 0; // 촬영 화면에 지금 보이는 컷 번호

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 열 수 없습니다: ' + src));
    img.src = src;
  });
}

async function loadStickers() {
  let list;
  try {
    const res = await fetch('api/stickers');
    if (!res.ok) throw new Error('서버 응답 ' + res.status);
    list = await res.json();
  } catch (err) {
    console.warn('스티커 목록을 가져오지 못해 기본 캐릭터를 씁니다', err);
    return;
  }
  const loaded = await Promise.allSettled(list.map(loadImage));
  stickers = loaded.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  const failed = loaded.length - stickers.length;
  if (failed) toast(`스티커 이미지 ${failed}개를 열지 못했습니다.`);
  cutouts = stickers.map(makeCutout).filter(Boolean);
  rerollBuddies(); // 스티커가 없을 때 뽑아 둔 빈 배치를 버린다
  buildBuddyGrid();
  if (stickers.length) {
    for (const k of Object.keys(sampleCache)) delete sampleCache[k]; // 샘플 사진도 스티커로 다시 만든다
    renderMascots();
    renderHomePreview();
    renderBuddy();
  }
}

/* ---------- 함께 찍는 친구 ----------
   컷마다 친구 한 명이 오른쪽 아래에 선다. 촬영 화면과 완성 사진에 같은 친구가 나오도록
   한 번 뽑은 배치(buddyPlan)를 기억해 두고, 촬영을 새로 시작하거나 친구를 바꾸면 다시 뽑는다. */

let buddyPlan = null; // 컷별 친구 — [{ n: 스티커 번호, tilt: 기울기 } | null], 아직 안 뽑았으면 null

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 컷마다 설 친구를 뽑는다. 골고루일 때는 컷마다 다른 친구가 무작위로 나온다
function rollBuddies() {
  const count = layout().count;
  if (!cutouts.length || state.buddy === 'none') return Array(count).fill(null);
  const order = shuffled(cutouts.map((_, n) => n));
  return Array.from({ length: count }, (_, i) => ({
    n: state.buddy === 'mix' ? order[i % order.length] : state.buddy % cutouts.length,
    tilt: (Math.random() * 2 - 1) * BUDDY_TILT_MAX,
  }));
}

function rerollBuddies() {
  buddyPlan = null;
}

// i 번 컷에 친구를 그린다 (없으면 아무것도 그리지 않는다)
function drawCutBuddy(ctx, i, x, y, w, h) {
  if (!buddyPlan) buddyPlan = rollBuddies();
  const buddy = buddyPlan[i];
  if (!buddy) return;
  drawBuddy(ctx, cutouts[buddy.n], buddy.tilt, x, y, w, h);
}

function buddyLabel() {
  if (state.buddy === 'none') return '친구: 없음';
  if (state.buddy === 'mix') return '친구: 골고루';
  return `친구: ${(state.buddy % cutouts.length) + 1}번`;
}

// 촬영 화면 위에 친구를 겹쳐 보여 준다 — 완성 사진과 같은 자리라 보면서 포즈를 맞출 수 있다
function renderBuddy(i = currentCut) {
  currentCut = i;
  const c = $('buddy');
  const aspect = layout().aspect;
  c.width = aspect >= 1 ? 1600 : 1200; // 창을 가득 채워도 흐려 보이지 않을 만큼
  c.height = Math.round(c.width / aspect);
  drawCutBuddy(c.getContext('2d'), i, 0, 0, c.width, c.height);
  const btn = $('btn-buddy');
  btn.hidden = !cutouts.length || state.busy; // 찍는 동안에는 화면을 가리지 않는다
  btn.textContent = buddyLabel() + ' ▾';
}

/* 친구 고르기 창 */

// 선택 창의 칸 하나 (value: 'mix' | 'none' | 스티커 번호)
function buddyTile(value, label, picture) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'buddy-tile';
  tile.dataset.value = String(value);
  if (picture) {
    tile.setAttribute('aria-label', label);
    tile.append(picture);
  } else {
    tile.textContent = label;
  }
  tile.addEventListener('click', () => pickBuddy(value));
  return tile;
}

// 친구 얼굴을 작게 그린 그림
function buddyThumb(cutout) {
  const c = document.createElement('canvas');
  c.width = c.height = BUDDY_THUMB;
  const k = Math.min(BUDDY_THUMB / cutout.width, BUDDY_THUMB / cutout.height);
  const w = cutout.width * k;
  const h = cutout.height * k;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cutout, (BUDDY_THUMB - w) / 2, (BUDDY_THUMB - h) / 2, w, h);
  return c;
}

// 선택 창의 목록을 만든다 — 스티커를 다 불러온 뒤 한 번만
function buildBuddyGrid() {
  const tiles = [buddyTile('mix', '골고루'), buddyTile('none', '없음')];
  cutouts.forEach((cutout, k) => tiles.push(buddyTile(k, `친구 ${k + 1}`, buddyThumb(cutout))));
  $('buddy-grid').replaceChildren(...tiles);
}

function markBuddyGrid() {
  const current = Number.isInteger(state.buddy) ? String(state.buddy % cutouts.length) : state.buddy;
  for (const tile of $('buddy-grid').children) {
    tile.setAttribute('aria-pressed', String(tile.dataset.value === current));
  }
}

function openBuddyPicker() {
  if (!cutouts.length || state.busy) return;
  markBuddyGrid();
  $('buddy-modal').hidden = false;
  const picked = $('buddy-grid').querySelector('[aria-pressed="true"]');
  if (picked) {
    picked.scrollIntoView({ block: 'nearest' });
    picked.focus({ preventScroll: true });
  }
}

function closeBuddyPicker() {
  const modal = $('buddy-modal');
  if (modal.hidden) return;
  const hadFocus = modal.contains(document.activeElement);
  modal.hidden = true;
  if (hadFocus) $('btn-buddy').focus(); // 포커스가 사라지지 않게 연 버튼으로 돌려준다
}

// 골고루 · 없음 · 친구 한 명 가운데 하나를 고른다
function pickBuddy(value) {
  state.buddy = value;
  rerollBuddies();
  saveSettings();
  renderBuddy();
  closeBuddyPicker();
}

// 스티커를 흰 둥근 카드 위에 올려 그린다 (배경이 흰 이미지도 자연스럽게 보이도록)
function drawStickerCard(ctx, img, cx, cy, box, rot = 0) {
  const r = box * 0.16;
  const lw = Math.max(2, box * 0.03);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  rrect(ctx, -box / 2, -box / 2, box, box, r);
  paintShape(ctx, '#ffffff', 0);
  ctx.save();
  ctx.clip();
  drawContain(ctx, img, 0, 0, box * 0.94);
  ctx.restore();
  rrect(ctx, -box / 2, -box / 2, box, box, r);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

// 샘플 사진 가운데에 스티커 한 장을 크게 올린다
function stickerSubject(ctx, w, h, n) {
  const img = stickers[(n * 3 + 6) % stickers.length]; // 컷마다 다른 스티커가 나오게 건너뛰며 고른다
  drawStickerCard(ctx, img, w / 2, h * 0.5, Math.min(w, h) * 0.66, [-0.05, 0.04, -0.03, 0.05][n]);
}

// 이미지를 (cx, cy) 중심의 box×box 칸 안에 비율을 지켜 그린다
function drawContain(ctx, img, cx, cy, box) {
  const k = Math.min(box / img.naturalWidth, box / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

// HTML 의 <canvas data-mascot="..."> 자리에 스티커(있으면) 또는 기본 캐릭터를 그려 넣는다
function renderMascots() {
  const spots = document.querySelectorAll('canvas[data-mascot]');
  spots.forEach((c, i) => {
    c.width = 240;
    c.height = 288;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    if (stickers.length) {
      drawStickerCard(ctx, stickers[(i * 5) % stickers.length], 120, 150, 214);
      return;
    }
    const draw = MASCOTS[c.dataset.mascot];
    if (draw) draw(ctx, 120, 168, 76, c.dataset.pose);
  });
}

/* ---------- 효과음 ---------- */

let audioCtx = null;
function audio() {
  if (state.muted) return null;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch (e) {
    return null;
  }
}

function beep(freq, dur) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.18, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

function shutterSound() {
  const ac = audio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * 0.09);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  const gain = ac.createGain();
  gain.gain.value = 0.5;
  src.buffer = buf;
  src.connect(gain).connect(ac.destination);
  src.start();
}

/* ---------- 샘플 사진 (카메라가 없을 때) ---------- */

const sampleCache = {};
function sampleShot(i) {
  const key = state.layout + ':' + i;
  if (!sampleCache[key]) sampleCache[key] = drawSample(i, layout().aspect, stickers.length ? stickerSubject : undefined);
  return sampleCache[key];
}

function showSample(i) {
  const s = sampleShot(i);
  const c = $('sample-view');
  c.width = s.width;
  c.height = s.height;
  c.getContext('2d').drawImage(s, 0, 0);
}

function enterDemo(reason) {
  state.demo = true;
  $('demo-text').textContent = reason;
  $('demo-banner').hidden = false;
  $('sample-view').classList.add('show');
  showSample(state.retakeIndex === null ? 0 : state.retakeIndex);
  $('btn-shoot').disabled = state.busy;
  fitScreen(); // 안내 띠가 생겨 내용 높이가 달라졌다
}

function exitDemo() {
  state.demo = false;
  $('demo-banner').hidden = true;
  $('sample-view').classList.remove('show');
  fitScreen();
}

/* ---------- 카메라 ---------- */

const video = $('video');
let stream = null;
let camToken = 0; // 화면을 떠난 뒤 늦게 도착한 카메라 응답을 버리기 위한 번호

function stopCamera() {
  camToken++;
  if (stream) {
    for (const t of stream.getTracks()) t.stop();
    stream = null;
  }
  video.srcObject = null;
  $('btn-shoot').disabled = true;
}

function cameraErrorText(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '카메라 권한이 꺼져 있어 샘플 사진으로 진행해요.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return '카메라를 다른 프로그램이 쓰고 있어 샘플 사진으로 진행해요.';
  }
  return '카메라가 연결되지 않아 샘플 사진으로 진행해요.';
}

// 카메라를 켠다. 켤 수 없으면 샘플 사진 모드로 넘어간다.
async function startCamera() {
  stopCamera();
  exitDemo();
  const token = camToken;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    enterDemo('이 주소에서는 카메라를 쓸 수 없어 샘플 사진으로 진행해요.');
    return;
  }

  const base = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  let s;
  try {
    try {
      const v = state.deviceId ? { ...base, deviceId: { exact: state.deviceId } } : { ...base, facingMode: 'user' };
      s = await navigator.mediaDevices.getUserMedia({ video: v, audio: false });
    } catch (err) {
      // 저장해 둔 카메라가 빠져 있으면 기본 카메라로 다시 시도
      if (!state.deviceId || err.name === 'NotAllowedError') throw err;
      state.deviceId = '';
      saveSettings();
      s = await navigator.mediaDevices.getUserMedia({ video: { ...base, facingMode: 'user' }, audio: false });
    }
  } catch (err) {
    if (token !== camToken) return;
    console.warn('카메라를 시작하지 못해 샘플 모드로 전환합니다', err);
    enterDemo(cameraErrorText(err));
    return;
  }

  if (token !== camToken) {
    for (const t of s.getTracks()) t.stop();
    return;
  }

  stream = s;
  video.srcObject = s;
  try {
    await video.play();
  } catch (err) {
    console.warn('video.play() 실패', err);
  }
  if (token !== camToken) return;
  $('btn-shoot').disabled = state.busy;
  await listCameras();
}

async function listCameras() {
  const sel = $('sel-camera');
  let devices = [];
  try {
    devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  } catch (err) {
    console.warn('카메라 목록을 가져오지 못했습니다', err);
    return;
  }
  const track = stream && stream.getVideoTracks()[0];
  const activeId = track ? track.getSettings().deviceId : '';
  sel.innerHTML = '';
  devices.forEach((d, i) => {
    const o = document.createElement('option');
    o.value = d.deviceId;
    o.textContent = d.label || '카메라 ' + (i + 1);
    sel.appendChild(o);
  });
  if (!devices.length) {
    const o = document.createElement('option');
    o.value = '';
    o.textContent = '기본 카메라';
    sel.appendChild(o);
  }
  sel.value = state.deviceId || activeId || '';
}

/* ---------- 촬영 ---------- */

// 원본(src)을 한 컷 비율로 가운데 잘라 canvas 로 만든다
function captureFrame(src, sw, sh, aspect, mirror) {
  let cw;
  let ch;
  if (sw / sh > aspect) {
    ch = sh;
    cw = sh * aspect;
  } else {
    cw = sw;
    ch = sw / aspect;
  }
  const sx = (sw - cw) / 2;
  const sy = (sh - ch) / 2;
  const long = Math.min(1440, Math.round(Math.max(cw, ch)));
  const outW = aspect >= 1 ? long : Math.round(long * aspect);
  const outH = aspect >= 1 ? Math.round(long / aspect) : long;
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d');
  if (mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, sx, sy, cw, ch, 0, 0, outW, outH);
  return c;
}

function thumbUrl(shot) {
  const c = document.createElement('canvas');
  c.width = 200;
  c.height = Math.round(200 / (shot.width / shot.height));
  const ctx = c.getContext('2d');
  if ('filter' in ctx) ctx.filter = filterCss();
  ctx.drawImage(shot, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

function renderThumbs(containerId, current, onClick) {
  const box = $(containerId);
  box.innerHTML = '';
  for (let i = 0; i < layout().count; i++) {
    const el = document.createElement(onClick ? 'button' : 'div');
    el.className = 'thumb';
    if (onClick) {
      el.type = 'button';
      el.setAttribute('aria-label', i + 1 + '번 컷 다시 찍기');
      el.addEventListener('click', () => onClick(i));
    }
    el.textContent = String(i + 1);
    if (state.shots[i]) {
      el.classList.add('filled');
      el.style.backgroundImage = `url(${thumbUrl(state.shots[i])})`;
    }
    if (i === current) el.classList.add('current');
    box.appendChild(el);
  }
}

function setShotLabel(i) {
  $('shot-label').textContent = i + 1 + ' / ' + layout().count;
  renderBuddy(i);
}

function restartAnim(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

const canShoot = () => Boolean(stream) || state.demo;

let seqToken = 0; // 촬영 도중 화면을 나가면 진행 중인 촬영을 멈추기 위한 번호

async function runSequence(indices) {
  if (state.busy || !canShoot()) return;
  const token = ++seqToken;
  const alive = () => token === seqToken;
  state.busy = true;
  $('screen-shoot').classList.add('shooting');
  $('btn-shoot').disabled = true;
  $('upload-label').style.visibility = 'hidden';
  $('rec-dot').classList.add('on');
  const cd = $('countdown');
  const freeze = $('freeze');

  try {
    for (const i of indices) {
      setShotLabel(i);
      renderThumbs('thumbs', i);
      if (state.demo) showSample(i);

      for (let n = state.countdown; n >= 1; n--) {
        cd.textContent = String(n);
        restartAnim(cd, 'tick');
        beep(n === 1 ? 1100 : 760, 0.12);
        await sleep(1000);
        if (!alive()) return;
      }
      cd.textContent = '';
      cd.classList.remove('tick');

      let shot;
      if (state.demo) {
        const src = sampleShot(i);
        shot = captureFrame(src, src.width, src.height, layout().aspect, false);
      } else {
        if (!video.videoWidth) throw new Error('카메라 영상이 준비되지 않았습니다');
        shot = captureFrame(video, video.videoWidth, video.videoHeight, layout().aspect, state.mirror);
      }
      state.shots[i] = shot;
      shutterSound();
      restartAnim($('flash'), 'go');

      // 방금 찍힌 컷을 잠깐 보여 준다
      freeze.width = shot.width;
      freeze.height = shot.height;
      freeze.getContext('2d').drawImage(shot, 0, 0);
      freeze.classList.add('show');
      renderThumbs('thumbs', i);
      await sleep(1300);
      freeze.classList.remove('show');
      if (!alive()) return;
    }
    state.busy = false;
    finishShooting();
  } catch (err) {
    console.error('촬영 실패', err);
    toast('촬영 중 문제가 생겼습니다: ' + err.message);
  } finally {
    if (alive()) {
      state.busy = false;
      cd.textContent = '';
      freeze.classList.remove('show');
      $('rec-dot').classList.remove('on');
      $('upload-label').style.visibility = '';
      $('btn-shoot').disabled = !canShoot();
      $('screen-shoot').classList.remove('shooting');
      renderBuddy(); // 찍는 동안 숨겼던 친구 버튼을 되돌린다
    }
  }
}

function cancelSequence() {
  seqToken++;
  state.busy = false;
  $('screen-shoot').classList.remove('shooting');
  $('countdown').textContent = '';
  $('freeze').classList.remove('show');
  $('rec-dot').classList.remove('on');
  $('upload-label').style.visibility = '';
}

function allShotsReady() {
  for (let i = 0; i < layout().count; i++) if (!state.shots[i]) return false;
  return true;
}

function finishShooting() {
  state.retakeIndex = null;
  stopCamera();
  exitDemo();
  enterResult();
}

function enterShoot(retakeIndex = null) {
  state.retakeIndex = retakeIndex;
  if (retakeIndex === null) {
    state.shots = [];
    rerollBuddies(); // 새로 찍을 때마다 친구를 다시 뽑는다 (한 컷만 다시 찍을 때는 그대로)
  }
  applyAspect();
  video.classList.toggle('mirror', state.mirror);
  for (const id of ['video', 'freeze', 'sample-view']) $(id).style.filter = filterCss();
  $('btn-shoot').textContent = retakeIndex === null ? '촬영 시작' : retakeIndex + 1 + '번 컷 다시 찍기';
  setShotLabel(retakeIndex === null ? 0 : retakeIndex);
  renderThumbs('thumbs', retakeIndex === null ? 0 : retakeIndex);
  showScreen('shoot');
  startCamera();
}

function startShooting() {
  if (state.retakeIndex !== null) {
    runSequence([state.retakeIndex]);
  } else {
    state.shots = [];
    runSequence([...Array(layout().count).keys()]);
  }
}

// 직접 가져온 사진 파일로 컷 채우기
async function handleFiles(files) {
  if (state.busy) return;
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) return;
  const count = layout().count;
  let failed = 0;
  for (const file of list) {
    let slot = state.retakeIndex;
    if (slot === null) {
      slot = 0;
      while (slot < count && state.shots[slot]) slot++;
      if (slot >= count) break;
    }
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      state.shots[slot] = captureFrame(bmp, bmp.width, bmp.height, layout().aspect, false);
      bmp.close();
    } catch (err) {
      console.error('사진을 읽지 못했습니다', file.name, err);
      failed++;
      continue;
    }
    if (state.retakeIndex !== null) break;
  }
  if (failed) toast(failed + '장은 읽을 수 없는 파일이라 건너뛰었습니다.');
  if (allShotsReady()) {
    finishShooting();
  } else {
    const filled = state.shots.filter(Boolean).length;
    renderThumbs('thumbs', filled);
    setShotLabel(Math.min(filled, count - 1));
    if (!failed) toast(`사진 ${filled}/${count}장. ${count - filled}장을 더 올려 주세요.`);
  }
}

/* ---------- 합성 ---------- */

// i = 컷 번호 (함께 찍는 친구를 고르는 데 쓴다)
function drawPhoto(ctx, shot, i, x, y, w, h, t) {
  // 둥근 흰 테두리 + 둥글게 잘린 사진
  rrect(ctx, x - 8, y - 8, w + 16, h + 16, 22);
  ctx.fillStyle = t.mat;
  ctx.fill();
  ctx.save();
  rrect(ctx, x, y, w, h, 16);
  ctx.clip();
  if (!shot) {
    ctx.fillStyle = '#e9dfd6';
    ctx.fillRect(x, y, w, h);
  } else {
    // 가운데 맞춰 꽉 채우기
    const sa = shot.width / shot.height;
    const da = w / h;
    let sw = shot.width;
    let sh = shot.height;
    if (sa > da) sw = sh * da;
    else sh = sw / da;
    if ('filter' in ctx) ctx.filter = filterCss();
    ctx.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, x, y, w, h);
    if ('filter' in ctx) ctx.filter = 'none'; // 친구에게는 사진 필터를 입히지 않는다
  }
  drawCutBuddy(ctx, i, x, y, w, h);
  ctx.restore();
}

function todayText() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

// 아래쪽 문구/날짜 + 양옆 캐릭터. (cx, top, w, h) = 문구가 들어갈 영역
function drawFooter(ctx, cx, top, w, h, t, scale) {
  const ms = 30 * scale; // 캐릭터 크기
  const my = top + h / 2 + 6 * scale;
  if (stickers.length) {
    // 프레임마다 다른 스티커가 나오도록 프레임 순서로 고른다
    const ti = THEMES.indexOf(t);
    const box = 92 * scale;
    drawStickerCard(ctx, stickers[(ti * 2) % stickers.length], cx - w / 2 + 62 * scale, top + h / 2, box, -0.06);
    drawStickerCard(ctx, stickers[(ti * 2 + 1) % stickers.length], cx + w / 2 - 62 * scale, top + h / 2, box, 0.06);
  } else {
    drawPenguin(ctx, cx - w / 2 + 62 * scale, my, ms, 'wave');
    drawReindeer(ctx, cx + w / 2 - 62 * scale, my + 2 * scale, ms);
  }

  const caption = state.caption.trim();
  const date = state.showDate ? todayText() : '';
  if (!caption && !date) return;

  let size = Math.round(40 * scale);
  const fontOf = (s) => `bold ${s}px "Segoe Print", "Comic Sans MS", "Malgun Gothic", sans-serif`;
  ctx.font = fontOf(size);
  const maxW = w - 236 * scale;
  while (caption && ctx.measureText(caption).width > maxW && size > 14) {
    size -= 2;
    ctx.font = fontOf(size);
  }
  const dateSize = Math.round(19 * scale);
  const gap = caption && date ? 8 * scale : 0;
  const blockH = (caption ? size : 0) + gap + (date ? dateSize : 0);
  let y = top + (h - blockH) / 2;

  ctx.fillStyle = t.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if (caption) {
    ctx.font = fontOf(size);
    ctx.fillText(caption, cx, y);
    y += size + gap;
  }
  if (date) {
    ctx.font = `bold ${dateSize}px "Segoe UI", "Malgun Gothic", sans-serif`;
    ctx.globalAlpha = 0.7;
    ctx.fillText(date, cx, y);
    ctx.globalAlpha = 1;
  }
}

// 세로 띠 한 장 — 너비 600 기준으로 그리고 STRIP_SCALE 배로 키운다.
// 높이는 컷 비율에 따라 달라진다: 가로 컷(4:3)이면 600×1800, 세로 컷(3:4)이면 600×3032
function composeStrip(shots) {
  const { aspect, count } = layout();
  const cw = STRIP_W - STRIP_MARGIN * 2; // 528
  const chh = Math.round(cw / aspect); // 가로 컷 396, 세로 컷 704
  const photosBottom = STRIP_MARGIN + count * chh + (count - 1) * STRIP_GAP;
  const sheetH = photosBottom + STRIP_FOOT;

  const c = document.createElement('canvas');
  c.width = STRIP_W * STRIP_SCALE;
  c.height = sheetH * STRIP_SCALE;
  const ctx = c.getContext('2d');
  ctx.scale(STRIP_SCALE, STRIP_SCALE);
  const t = theme();
  t.paint(ctx, STRIP_W, sheetH);

  for (let i = 0; i < count; i++) {
    drawPhoto(ctx, shots[i], i, STRIP_MARGIN, STRIP_MARGIN + i * (chh + STRIP_GAP), cw, chh, t);
  }
  const footTop = photosBottom + 8;
  drawFooter(ctx, STRIP_W / 2, footTop, STRIP_W, sheetH - footTop, t, 1);
  return c;
}

// 2×2 엽서형 (1200×1800)
function composeGrid(shots) {
  const c = document.createElement('canvas');
  c.width = SHEET_W;
  c.height = SHEET_H;
  const ctx = c.getContext('2d');
  const t = theme();
  t.paint(ctx, c.width, c.height);

  const m = 54;
  const gap = 28;
  const cw = (SHEET_W - m * 2 - gap) / 2; // 532
  const chh = Math.round(cw / LAYOUTS.grid.aspect); // 709
  for (let i = 0; i < 4; i++) {
    const x = m + (i % 2) * (cw + gap);
    const y = m + Math.floor(i / 2) * (chh + gap);
    drawPhoto(ctx, shots[i], i, x, y, cw, chh, t);
  }
  const footTop = m + chh * 2 + gap + 8;
  drawFooter(ctx, SHEET_W / 2, footTop, SHEET_W, SHEET_H - footTop, t, 1.9);
  return c;
}

// 전송/저장용 최종 이미지
function composeOutput(shots = state.shots) {
  return layout().shape === 'grid' ? composeGrid(shots) : composeStrip(shots);
}

/* ---------- 결과 화면 ---------- */

function renderPreview() {
  const out = composeOutput();
  const pv = $('preview');
  pv.width = out.width;
  pv.height = out.height;
  pv.getContext('2d').drawImage(out, 0, 0);
}

function renderThemeSwatches() {
  const box = $('themes');
  box.innerHTML = '';
  for (const t of THEMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.title = t.name;
    b.setAttribute('aria-label', t.name);
    b.setAttribute('aria-pressed', String(t.id === state.theme));
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    t.paint(c.getContext('2d'), 96, 96);
    b.style.backgroundImage = `url(${c.toDataURL()})`;
    b.addEventListener('click', () => {
      state.theme = t.id;
      saveSettings();
      renderThemeSwatches();
      renderPreview();
    });
    box.appendChild(b);
  }
}

function renderFilterChips() {
  const box = $('filters');
  box.innerHTML = '';
  for (const f of FILTERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = f.name;
    b.setAttribute('aria-pressed', String(f.id === state.filter));
    b.addEventListener('click', () => {
      state.filter = f.id;
      saveSettings();
      renderFilterChips();
      renderResultThumbs();
      renderPreview();
    });
    box.appendChild(b);
  }
}

function renderResultThumbs() {
  renderThumbs('result-thumbs', -1, (i) => enterShoot(i));
}

function enterResult() {
  applyAspect();
  $('caption').value = state.caption;
  $('chk-date').checked = state.showDate;
  renderThemeSwatches();
  renderFilterChips();
  renderResultThumbs();
  renderPreview();
  showScreen('result');
}

/* ---------- QR 전송 / 저장 ---------- */

function canvasBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 만들지 못했습니다'))), type, quality);
  });
}

function drawQr(canvas, text) {
  const qr = makeQr(text);
  const quiet = 4; // QR 둘레 흰 여백(모듈 수)
  const px = 10;
  const n = qr.size + quiet * 2;
  canvas.width = n * px;
  canvas.height = n * px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.isDark(x, y)) ctx.fillRect((x + quiet) * px, (y + quiet) * px, px, px);
    }
  }
}

function closeQr() {
  $('qr-modal').hidden = true;
}

// 완성 사진을 부스 서버에 올리고, 휴대폰이 받아 갈 주소를 QR 로 보여 준다
async function sendToPhone() {
  const btn = $('btn-qr');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'QR 만드는 중…';
  try {
    const blob = await canvasBlob(composeOutput(), 'image/jpeg', 0.92);
    const res = await fetch('api/photos', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
    if (!res.ok) throw new Error('서버 응답 ' + res.status);
    const info = await res.json();
    drawQr($('qr-canvas'), info.url);
    $('qr-url').textContent = info.url;
    $('qr-warn').hidden = info.lan;
    $('qr-modal').hidden = false;
    $('qr-close').focus();
  } catch (err) {
    console.error('QR 전송 준비 실패', err);
    toast('QR을 만들지 못했습니다. start.bat 으로 실행 중인지 확인해 주세요. (' + err.message + ')', 6000);
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;

// QR 전송은 사진을 받아 줄 부스 서버(server.js)가 있어야 한다.
// 서버 없이 열린 경우(정적 호스팅)에는 큰 버튼을 "저장"으로 바꾸고 작은 저장 버튼은 숨긴다.
let hasServer = true;
async function checkServer() {
  try {
    const res = await fetch('api/booth');
    hasServer = res.ok;
  } catch (err) {
    console.warn('부스 서버를 확인하지 못했습니다', err);
    hasServer = false;
  }
  if (hasServer) return;
  document.documentElement.classList.add('no-server');
  $('btn-qr').textContent = IS_TOUCH ? '📥 내 폰에 저장' : '📥 사진 저장';
  $('btn-save').hidden = true;
}

async function savePhoto() {
  try {
    const blob = await canvasBlob(composeOutput());
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const name = `photobooth-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;

    // 휴대폰: 공유 창을 띄워 "이미지 저장"으로 사진 앱에 바로 넣을 수 있게 한다 (안 되면 아래 내려받기로)
    if (IS_TOUCH && navigator.canShare) {
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (err) {
          if (err.name === 'AbortError') return; // 사용자가 공유 창을 닫음
          console.warn('공유 창을 열지 못해 내려받기로 저장합니다', err);
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('사진을 저장했습니다.');
  } catch (err) {
    console.error('저장 실패', err);
    toast('사진을 저장하지 못했습니다: ' + err.message);
  }
}

/* ---------- 입구 화면 ---------- */

function renderLayoutPick() {
  for (const card of document.querySelectorAll('.layout-card')) {
    card.setAttribute('aria-checked', String(card.dataset.layout === state.layout));
  }
}

// 입구의 "이렇게 나와요!" — 샘플 사진을 지금 설정(모양·프레임·문구)대로 합성해 보여 준다
function renderHomePreview() {
  const shots = [0, 1, 2, 3].map(sampleShot);
  const out = composeOutput(shots);
  const pv = $('home-preview');
  pv.width = layout().shape === 'grid' ? 480 : 300;
  pv.height = Math.round((pv.width * out.height) / out.width);
  const ctx = pv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(out, 0, 0, pv.width, pv.height);
}

let entering = false;
async function enterBooth() {
  if (entering) return;
  entering = true;
  audio(); // 첫 터치에서 소리 재생을 허용받는다
  $('curtain').classList.add('open');
  await sleep(950);
  enterShoot(null);
  $('curtain').classList.remove('open');
  entering = false;
}

function goHome() {
  cancelSequence();
  stopCamera();
  exitDemo();
  state.shots = [];
  state.retakeIndex = null;
  closeQr();
  closeBuddyPicker();
  renderHomePreview();
  showScreen('home');
}

/* ---------- 이벤트 연결 ---------- */

function renderMute() {
  const b = $('btn-mute');
  b.classList.toggle('off', state.muted);
  b.setAttribute('aria-label', state.muted ? '효과음 켜기' : '효과음 끄기');
}

function bindEvents() {
  $('btn-enter').addEventListener('click', enterBooth);

  for (const card of document.querySelectorAll('.layout-card')) {
    card.addEventListener('click', () => {
      state.layout = card.dataset.layout;
      applyAspect();
      saveSettings();
      renderLayoutPick();
      renderHomePreview();
    });
  }

  $('btn-exit').addEventListener('click', () => {
    // 한 컷만 다시 찍던 중이면 결과 화면으로 돌아간다
    if (state.retakeIndex !== null && allShotsReady()) {
      cancelSequence();
      finishShooting();
    } else {
      goHome();
    }
  });
  $('btn-shoot').addEventListener('click', startShooting);
  $('btn-buddy').addEventListener('click', openBuddyPicker);
  $('buddy-close').addEventListener('click', closeBuddyPicker);
  $('buddy-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeBuddyPicker();
  });
  $('btn-retry-cam').addEventListener('click', () => {
    if (!state.busy) startCamera();
  });

  $('file-input').addEventListener('change', (e) => {
    handleFiles(e.target.files);
    e.target.value = '';
  });

  $('sel-camera').addEventListener('change', (e) => {
    state.deviceId = e.target.value;
    saveSettings();
    if (!state.busy) startCamera();
  });
  $('sel-timer').addEventListener('change', (e) => {
    state.countdown = Number(e.target.value);
    saveSettings();
  });
  $('chk-mirror').addEventListener('change', (e) => {
    state.mirror = e.target.checked;
    video.classList.toggle('mirror', state.mirror);
    saveSettings();
  });

  $('caption').addEventListener('input', (e) => {
    state.caption = e.target.value;
    saveSettings();
    renderPreview();
  });
  $('chk-date').addEventListener('change', (e) => {
    state.showDate = e.target.checked;
    saveSettings();
    renderPreview();
  });

  $('btn-qr').addEventListener('click', () => (hasServer ? sendToPhone() : savePhoto()));
  $('qr-close').addEventListener('click', closeQr);
  $('qr-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeQr();
  });
  $('btn-save').addEventListener('click', savePhoto);
  $('btn-retake').addEventListener('click', () => enterShoot(null));
  $('btn-home').addEventListener('click', goHome);

  $('btn-mute').addEventListener('click', () => {
    state.muted = !state.muted;
    saveSettings();
    renderMute();
  });
  $('btn-full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch((err) => toast('전체 화면을 쓸 수 없습니다: ' + err.message));
  });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      closeQr();
      closeBuddyPicker();
      return;
    }
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    if (!$('buddy-modal').hidden) return; // 친구를 고르는 동안에는 촬영 단축키를 막는다
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'TEXTAREA') return;
    if (state.screen === 'home') {
      e.preventDefault();
      enterBooth();
    } else if (state.screen === 'shoot' && !state.busy && canShoot()) {
      e.preventDefault();
      startShooting();
    }
  });

  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      if (state.screen !== 'shoot' || state.busy) return;
      // 샘플 모드 중에 카메라가 꽂히면 바로 카메라로 바꾼다
      if (state.demo) startCamera();
      else listCameras();
    });
  }
}

function init() {
  loadSettings();
  applyAspect();
  renderMascots();
  renderLayoutPick();
  renderHomePreview();
  renderMute();
  $('sel-timer').value = String(state.countdown);
  $('chk-mirror').checked = state.mirror;
  bindEvents();
  if (IS_TOUCH) $('btn-save').textContent = '내 폰에 저장';
  if (!document.documentElement.requestFullscreen) $('btn-full').hidden = true; // 아이폰 등 전체 화면을 못 쓰는 기기
  // 창 크기가 바뀌거나 화면 내용의 크기가 바뀌면 다시 맞춘다
  window.addEventListener('resize', fitScreen);
  const ro = new ResizeObserver(fitScreen);
  for (const el of document.querySelectorAll('.fit')) ro.observe(el);
  fitScreen();
  checkServer();
  loadStickers();
}

init();
