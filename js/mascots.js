'use strict';

/* 포토부스 그림 모음 (모두 canvas 로 직접 그린 오리지널 캐릭터)
   - 캐릭터: 펭귄 / 루돌프 / 눈사람
   - 소품: 하트, 별, 선물, 트리
   - drawSample(): 카메라가 없을 때 쓰는 샘플 사진 4장
   좌표 규칙: (x, y) = 몸통 중심, s = 몸통 반지름 정도의 크기 */

const INK = '#6b4a3a'; // 손그림 느낌의 갈색 외곽선

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 현재 경로를 채우고(fill) 외곽선(lw > 0 일 때)을 그린다
function paintShape(ctx, fill, lw) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function ell(ctx, x, y, rx, ry, fill, lw, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  paintShape(ctx, fill, lw);
}

function strokeLine(ctx, pts, lw) {
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of pts) {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.stroke();
}

// 점 눈 + 볼터치
function drawFace(ctx, x, y, s) {
  ell(ctx, x - 0.3 * s, y, 0.065 * s, 0.085 * s, INK, 0);
  ell(ctx, x + 0.3 * s, y, 0.065 * s, 0.085 * s, INK, 0);
  ell(ctx, x - 0.54 * s, y + 0.18 * s, 0.16 * s, 0.09 * s, 'rgba(255,125,150,.5)', 0);
  ell(ctx, x + 0.54 * s, y + 0.18 * s, 0.16 * s, 0.09 * s, 'rgba(255,125,150,.5)', 0);
}

// (x, y) = 모자 아래쪽 가운데
function drawSantaHat(ctx, x, y, s) {
  const lw = 0.08 * s;
  ctx.beginPath();
  ctx.moveTo(x - 0.55 * s, y + 0.05 * s);
  ctx.quadraticCurveTo(x - 0.1 * s, y - 0.95 * s, x + 0.6 * s, y - 0.55 * s);
  ctx.quadraticCurveTo(x + 0.35 * s, y - 0.25 * s, x + 0.55 * s, y + 0.05 * s);
  ctx.closePath();
  paintShape(ctx, '#f2788c', lw);
  rrect(ctx, x - 0.68 * s, y - 0.08 * s, 1.36 * s, 0.26 * s, 0.13 * s);
  paintShape(ctx, '#ffffff', lw);
  ell(ctx, x + 0.64 * s, y - 0.55 * s, 0.16 * s, 0.16 * s, '#ffffff', lw);
}

/* ---------- 캐릭터 ---------- */

// pose: 'stand' | 'wave'(한쪽 날개 인사) | 'cheer'(양쪽 만세)
function drawPenguin(ctx, x, y, s, pose = 'stand') {
  const lw = 0.07 * s;
  const blue = '#9cc3e6';
  ell(ctx, x - 0.36 * s, y + 1.04 * s, 0.26 * s, 0.12 * s, '#ffc35a', lw);
  ell(ctx, x + 0.36 * s, y + 1.04 * s, 0.26 * s, 0.12 * s, '#ffc35a', lw);
  const up = (side) => ell(ctx, x + side * 1.02 * s, y - 0.4 * s, 0.18 * s, 0.42 * s, blue, lw, side * 0.9);
  const down = (side) => ell(ctx, x + side * 0.98 * s, y + 0.15 * s, 0.18 * s, 0.42 * s, blue, lw, side * -0.35);
  if (pose === 'cheer' || pose === 'wave') up(-1);
  else down(-1);
  if (pose === 'cheer') up(1);
  else down(1);
  ell(ctx, x, y, s, 1.08 * s, blue, lw);
  ell(ctx, x, y + 0.2 * s, 0.72 * s, 0.8 * s, '#ffffff', 0);
  drawFace(ctx, x, y - 0.22 * s, s);
  ell(ctx, x, y - 0.06 * s, 0.13 * s, 0.085 * s, '#ffc35a', lw * 0.8);
  drawSantaHat(ctx, x, y - 0.96 * s, s * 0.8);
}

function drawReindeer(ctx, x, y, s) {
  const lw = 0.07 * s;
  const tan = '#e9c39b';
  const antlers = [];
  for (const side of [-1, 1]) {
    antlers.push([x + side * 0.45 * s, y - 0.85 * s, x + side * 0.7 * s, y - 1.5 * s]);
    antlers.push([x + side * 0.6 * s, y - 1.2 * s, x + side * 0.98 * s, y - 1.32 * s]);
    antlers.push([x + side * 0.54 * s, y - 1.05 * s, x + side * 0.3 * s, y - 1.38 * s]);
  }
  strokeLine(ctx, antlers, 0.13 * s);
  ell(ctx, x - 0.4 * s, y + 1.02 * s, 0.25 * s, 0.12 * s, '#c9976b', lw);
  ell(ctx, x + 0.4 * s, y + 1.02 * s, 0.25 * s, 0.12 * s, '#c9976b', lw);
  ell(ctx, x - 0.95 * s, y - 0.55 * s, 0.3 * s, 0.18 * s, tan, lw, 0.5);
  ell(ctx, x + 0.95 * s, y - 0.55 * s, 0.3 * s, 0.18 * s, tan, lw, -0.5);
  ell(ctx, x, y, s, 1.05 * s, tan, lw);
  ell(ctx, x, y + 0.24 * s, 0.5 * s, 0.38 * s, '#fff3e0', 0);
  drawFace(ctx, x, y - 0.18 * s, s);
  ell(ctx, x, y + 0.1 * s, 0.17 * s, 0.14 * s, '#f25c6e', lw * 0.8);
  // 목도리
  rrect(ctx, x + 0.28 * s, y + 0.82 * s, 0.3 * s, 0.52 * s, 0.1 * s);
  paintShape(ctx, '#8fd3b6', lw);
  rrect(ctx, x - 0.8 * s, y + 0.7 * s, 1.6 * s, 0.28 * s, 0.14 * s);
  paintShape(ctx, '#8fd3b6', lw);
}

function drawSnowman(ctx, x, y, s) {
  const lw = 0.07 * s;
  strokeLine(
    ctx,
    [
      [x - 0.8 * s, y + 0.3 * s, x - 1.38 * s, y - 0.12 * s],
      [x + 0.8 * s, y + 0.3 * s, x + 1.38 * s, y - 0.12 * s],
      [x - 1.2 * s, y + 0.02 * s, x - 1.42 * s, y + 0.16 * s],
      [x + 1.2 * s, y + 0.02 * s, x + 1.42 * s, y + 0.16 * s],
    ],
    0.1 * s
  );
  ell(ctx, x, y + 0.45 * s, 0.95 * s, 0.75 * s, '#ffffff', lw);
  ell(ctx, x, y - 0.45 * s, 0.72 * s, 0.66 * s, '#ffffff', lw);
  drawFace(ctx, x, y - 0.52 * s, s * 0.78);
  ctx.beginPath();
  ctx.moveTo(x - 0.03 * s, y - 0.43 * s);
  ctx.lineTo(x + 0.32 * s, y - 0.35 * s);
  ctx.lineTo(x - 0.03 * s, y - 0.28 * s);
  ctx.closePath();
  paintShape(ctx, '#ffa24a', lw * 0.8);
  rrect(ctx, x - 0.62 * s, y + 0.04 * s, 1.24 * s, 0.25 * s, 0.12 * s);
  paintShape(ctx, '#f2788c', lw);
  ell(ctx, x, y + 0.55 * s, 0.07 * s, 0.07 * s, INK, 0);
  ell(ctx, x, y + 0.82 * s, 0.07 * s, 0.07 * s, INK, 0);
  // 털모자
  ctx.beginPath();
  ctx.ellipse(x, y - 0.88 * s, 0.6 * s, 0.46 * s, 0, Math.PI, 0);
  ctx.closePath();
  paintShape(ctx, '#8fd3b6', lw);
  ell(ctx, x, y - 1.38 * s, 0.15 * s, 0.15 * s, '#ffffff', lw);
}

const MASCOTS = { penguin: drawPenguin, reindeer: drawReindeer, snowman: drawSnowman };

/* ---------- 소품 ---------- */

function drawStar(ctx, x, y, r, fill, lw) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  paintShape(ctx, fill, lw);
}

function drawHeart(ctx, x, y, r, fill, lw) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  ctx.closePath();
  paintShape(ctx, fill, lw);
}

function drawGift(ctx, x, y, s) {
  const lw = 0.09 * s;
  rrect(ctx, x - 0.8 * s, y - 0.5 * s, 1.6 * s, 1.3 * s, 0.14 * s);
  paintShape(ctx, '#ffc9d3', lw);
  ctx.fillStyle = '#fff6c9';
  ctx.fillRect(x - 0.14 * s, y - 0.5 * s, 0.28 * s, 1.3 * s);
  rrect(ctx, x - 0.92 * s, y - 0.72 * s, 1.84 * s, 0.4 * s, 0.12 * s);
  paintShape(ctx, '#f2788c', lw);
  ell(ctx, x - 0.3 * s, y - 0.92 * s, 0.3 * s, 0.2 * s, '#fff6c9', lw, -0.4);
  ell(ctx, x + 0.3 * s, y - 0.92 * s, 0.3 * s, 0.2 * s, '#fff6c9', lw, 0.4);
}

function drawTree(ctx, x, y, s) {
  const lw = 0.06 * s;
  rrect(ctx, x - 0.18 * s, y + 1.0 * s, 0.36 * s, 0.5 * s, 0.06 * s);
  paintShape(ctx, '#c9976b', lw);
  const tiers = [
    [1.15, 0.2, 1.1],
    [0.9, -0.45, 0.5],
    [0.65, -1.05, -0.1],
  ];
  for (const [half, top, bottom] of tiers) {
    ctx.beginPath();
    ctx.moveTo(x, y + top * s);
    ctx.lineTo(x + half * s, y + bottom * s);
    ctx.lineTo(x - half * s, y + bottom * s);
    ctx.closePath();
    paintShape(ctx, '#8fd3b6', lw);
  }
  const balls = [
    [-0.45, 0.75, '#f2788c'],
    [0.4, 0.6, '#fff6c9'],
    [-0.2, 0.15, '#fff6c9'],
    [0.3, -0.1, '#f2788c'],
    [0.6, 0.95, '#9cc3e6'],
  ];
  for (const [dx, dy, c] of balls) ell(ctx, x + dx * s, y + dy * s, 0.1 * s, 0.1 * s, c, lw * 0.7);
  drawStar(ctx, x, y - 1.12 * s, 0.26 * s, '#ffd76a', lw);
}

/* ---------- 샘플 사진 ---------- */

// 카메라가 없을 때 사진 대신 쓰는 그림. i = 0~3, aspect = 가로/세로
// subject(ctx, w, h, n) 를 주면 기본 캐릭터 대신 그 함수가 가운데 그림을 그린다
function drawSample(i, aspect, subject) {
  const w = aspect >= 1 ? 1200 : 900;
  const h = Math.round(w / aspect);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const n = ((i % 4) + 4) % 4;

  ctx.fillStyle = ['#ffd9e0', '#cdeedd', '#d6e8fa', '#fff0c9'][n];
  ctx.fillRect(0, 0, w, h);
  // 눈송이 (그림마다 위치가 달라지도록 간단한 규칙으로 흩뿌린다)
  for (let k = 0; k < 46; k++) {
    const px = ((k * 197 + n * 61) % 1000) / 1000;
    const py = ((k * 331 + n * 113) % 1000) / 1000;
    ell(ctx, px * w, py * h * 0.86, 4 + (k % 4) * 3, 4 + (k % 4) * 3, 'rgba(255,255,255,.85)', 0);
  }
  ell(ctx, w / 2, h * 1.04, w * 0.85, h * 0.24, 'rgba(255,255,255,.9)', 0); // 눈 쌓인 바닥

  const s = Math.min(w, h) * 0.2;
  const cx = w / 2;
  const cy = h * 0.57;
  if (subject) {
    subject(ctx, w, h, n);
  } else if (n === 0) {
    drawPenguin(ctx, cx, cy, s, 'wave');
    drawHeart(ctx, cx + 1.75 * s, cy - 1.2 * s, 0.3 * s, '#f2788c', 0.03 * s);
    drawHeart(ctx, cx + 1.3 * s, cy - 1.75 * s, 0.17 * s, '#ffffff', 0.03 * s);
  } else if (n === 1) {
    drawReindeer(ctx, cx, cy, s);
    drawGift(ctx, cx + 1.65 * s, cy + 0.6 * s, s * 0.45);
    drawStar(ctx, cx - 1.7 * s, cy - 1.2 * s, 0.28 * s, '#ffd76a', 0.03 * s);
  } else if (n === 2) {
    drawSnowman(ctx, cx, cy, s);
    drawStar(ctx, cx - 1.75 * s, cy - 1.35 * s, 0.3 * s, '#ffd76a', 0.03 * s);
    drawStar(ctx, cx + 1.7 * s, cy - 1.0 * s, 0.2 * s, '#ffffff', 0.03 * s);
  } else {
    drawTree(ctx, cx, cy - 0.75 * s, s * 1.1);
    drawPenguin(ctx, cx - 1.45 * s, cy + 0.45 * s, s * 0.6, 'cheer');
    drawReindeer(ctx, cx + 1.45 * s, cy + 0.45 * s, s * 0.6);
    drawSnowman(ctx, cx, cy + 0.72 * s, s * 0.52);
  }

  // 샘플임을 알리는 작은 표시
  ctx.font = `bold ${Math.round(s * 0.2)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(107,74,58,.45)';
  ctx.fillText('SAMPLE', w - s * 0.2, h - s * 0.14);
  return c;
}
