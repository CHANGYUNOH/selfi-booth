'use strict';

/* =========================================================
   함께 찍는 친구 — 스티커 캐릭터를 사진 컷 가장자리에 올린다.
   스티커 이미지는 배경이 흰색이라, 가장자리에서 이어진 흰 부분을 투명하게 따낸 뒤 쓴다.
   (캐릭터 몸통의 흰색은 외곽선에 막혀 있어 그대로 남는다)
   ========================================================= */

const BUDDY_BG_MIN = 236; // 이 값 이상으로 밝은(r·g·b 모두) 점을 배경으로 본다
const BUDDY_EDGE_DARK = 90; // 경계에서 이 값보다 어두운 점은 외곽선으로 보고 그대로 둔다
const BUDDY_GAP = 4; // 외곽선의 틈이 이 값의 두 배(점)보다 좁으면 막힌 것으로 본다
const BUDDY_BOX = 0.44; // 컷의 짧은 변에 대한 캐릭터 칸 크기
const BUDDY_MARGIN = 0.03; // 친구와 컷 가장자리 사이의 여백(컷의 짧은 변 대비)
const BUDDY_SMALL_SCALE = 0.8; // 위쪽·가운데 자리는 얼굴을 가리지 않게 작게 그린다
const BUDDY_THUMB = 160; // 친구 선택 창의 썸네일 한 변(px)
const BUDDY_CUT_OFF_BAND = 0.03; // 그림 높이의 이 비율만큼을 '맨 아래 띠'로 본다
const BUDDY_CUT_OFF_MIN = 0.5; // 맨 아래 띠가 가장 넓은 줄의 이 비율보다 넓으면 아래가 잘린 그림으로 본다
const BUDDY_TILT_MAX = 0.09; // 친구를 기울이는 최대 각도(라디안)

// 친구가 설 수 있는 자리. side: 1 = 오른쪽, -1 = 왼쪽 / row: 위(top)·가운데(mid)·아래(bottom)
const BUDDY_SPOTS = [
  { side: 1, row: 'bottom' },
  { side: -1, row: 'bottom' },
  { side: 1, row: 'top' },
  { side: -1, row: 'top' },
  { side: 1, row: 'mid' },
  { side: -1, row: 'mid' },
];

const buddyCutOffCache = new WeakMap();

// 한 줄에서 불투명한 점의 수
function buddySolidInRow(px, w, y) {
  let solid = 0;
  for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) solid++;
  return solid;
}

// 그림이 아래에서 반듯하게 잘린 상반신인지 — 그림 맨 아래 띠가 가장 넓은 줄의 절반보다 넓으면 그렇다고 본다
// (발끝까지 그려진 그림은 아래로 갈수록 좁아진다). 이런 그림은 위쪽 자리에 두면 잘린 선이 드러나므로 아래쪽에만 세운다
function buddyIsCutOff(cutout) {
  if (buddyCutOffCache.has(cutout)) return buddyCutOffCache.get(cutout);
  const w = cutout.width;
  const h = cutout.height;
  const px = cutout.getContext('2d').getImageData(0, 0, w, h).data;
  const rows = Array.from({ length: h }, (_, y) => buddySolidInRow(px, w, y));
  const top = rows.findIndex((n) => n > 0);
  const bottom = rows.findLastIndex((n) => n > 0);
  let cutOff = false;
  if (top >= 0) {
    const band = Math.max(2, Math.round((bottom - top) * BUDDY_CUT_OFF_BAND));
    const bandWidest = Math.max(...rows.slice(Math.max(top, bottom - band), bottom + 1));
    cutOff = bandWidest > Math.max(...rows) * BUDDY_CUT_OFF_MIN;
  }
  buddyCutOffCache.set(cutout, cutOff);
  return cutOff;
}

// 그 그림이 설 수 있는 자리들 — 아래가 잘린 그림은 아래쪽 구석에만 선다
function buddySpotsFor(cutout) {
  return buddyIsCutOff(cutout) ? BUDDY_SPOTS.filter((spot) => spot.row === 'bottom') : BUDDY_SPOTS;
}

// 배경 후보(밝거나 이미 투명한 점)를 표시한 배열 (1 = 후보)
function buddyLightMask(px, w, h) {
  const light = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const o = p * 4;
    const bright = px[o] >= BUDDY_BG_MIN && px[o + 1] >= BUDDY_BG_MIN && px[o + 2] >= BUDDY_BG_MIN;
    light[p] = px[o + 3] < 16 || bright ? 1 : 0;
  }
  return light;
}

// 둘레 BUDDY_GAP 칸이 모두 배경 후보인 점만 남긴다 → 외곽선의 좁은 틈으로는 지나갈 수 없게 된다
function buddyWideMask(light, w, h) {
  const wide = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let open = 1;
      for (let dy = -BUDDY_GAP; dy <= BUDDY_GAP && open; dy++) {
        for (let dx = -BUDDY_GAP; dx <= BUDDY_GAP; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && !light[ny * w + nx]) {
            open = 0;
            break;
          }
        }
      }
      wide[y * w + x] = open;
    }
  }
  return wide;
}

// from 에 든 점에서 시작해 allowed 인 이웃으로 번져 나가며 mask 에 표시한다. 번진 점들을 돌려준다.
// maxSteps 를 주면 그 걸음 수까지만 번진다.
function buddySpread(mask, allowed, from, w, h, maxSteps = Infinity) {
  let frontier = from;
  const reached = [];
  for (let step = 0; frontier.length && step < maxSteps; step++) {
    const next = [];
    const visit = (p) => {
      if (mask[p] || !allowed[p]) return;
      mask[p] = 1;
      next.push(p);
    };
    for (const p of frontier) {
      const x = p % w;
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (p >= w) visit(p - w);
      if (p < w * (h - 1)) visit(p + w);
    }
    reached.push(...next);
    frontier = next;
  }
  return reached;
}

// 가장자리에서 이어진 배경 점을 찾아 표시한 배열을 돌려준다 (1 = 배경)
// 캐릭터 외곽선에 좁은 틈이 있어도 몸통 안쪽 흰색까지 지워지지 않도록,
// 먼저 넓게 트인 곳으로만 번진 다음 외곽선 바로 앞까지 몇 걸음만 더 채운다.
function buddyBackgroundMask(px, w, h) {
  const light = buddyLightMask(px, w, h);
  const wide = buddyWideMask(light, w, h);
  const mask = new Uint8Array(w * h);
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  const seeds = border.filter((p) => wide[p]);
  for (const p of seeds) mask[p] = 1;
  const flooded = seeds.concat(buddySpread(mask, wide, seeds, w, h));
  buddySpread(mask, light, flooded, w, h, BUDDY_GAP * 2);
  return mask;
}

function buddyTouchesBackground(mask, p, w, h) {
  const x = p % w;
  const y = (p - x) / w;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx]) return true;
    }
  }
  return false;
}

// 흰 배경을 투명하게 만든 canvas 를 돌려준다. 점 정보를 읽을 수 없으면 null.
function makeCutout(img) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  let data;
  try {
    data = ctx.getImageData(0, 0, w, h);
  } catch (err) {
    console.warn('스티커 배경을 지우지 못했습니다', err);
    return null;
  }
  const px = data.data;
  // 네 귀퉁이가 이미 투명하면 배경을 따낸 이미지다 → 손대지 않고 그대로 쓴다
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  if (corners.every((p) => px[p * 4 + 3] < 16)) return c;
  const mask = buddyBackgroundMask(px, w, h);
  for (let p = 0; p < w * h; p++) {
    const o = p * 4;
    if (mask[p]) {
      px[o + 3] = 0;
      continue;
    }
    if (!buddyTouchesBackground(mask, p, w, h)) continue;
    // 배경과 맞닿은 점은 흰색이 섞여 있다 → 섞인 만큼 투명하게 하고 원래 색을 되살린다
    const light = Math.min(px[o], px[o + 1], px[o + 2]);
    if (light <= BUDDY_EDGE_DARK) continue;
    const a = (255 - light) / (255 - BUDDY_EDGE_DARK);
    for (let k = 0; k < 3; k++) px[o + k] = Math.max(0, Math.round(255 - (255 - px[o + k]) / a));
    px[o + 3] = Math.round(px[o + 3] * a);
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// (w, h) 크기의 컷에서 친구가 그려질 곳 — 중심(cx, cy), 크기(dw, dh), 기울기(tilt).
// 기울어진 그림까지 통째로 컷 안에 들어오도록 가장자리에서 여백만큼 띄운다.
// 아래가 잘린 그림은 기울이지 않고 컷 바닥에 딱 붙여, 잘린 선이 바닥과 이어지게 한다
function buddyPlace(cutout, spot, tilt, w, h) {
  const short = Math.min(w, h);
  const cutOff = buddyIsCutOff(cutout);
  const angle = cutOff ? 0 : tilt;
  const box = short * BUDDY_BOX * (spot.row === 'bottom' ? 1 : BUDDY_SMALL_SCALE);
  const k = Math.min(box / cutout.width, box / cutout.height);
  const dw = cutout.width * k;
  const dh = cutout.height * k;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const halfW = (dw * cos + dh * sin) / 2; // 기울인 그림을 감싸는 네모의 절반 크기
  const halfH = (dw * sin + dh * cos) / 2;
  const margin = short * BUDDY_MARGIN;
  const cx = spot.side > 0 ? w - margin - halfW : margin + halfW;
  const cyByRow = { top: margin + halfH, mid: h / 2, bottom: h - (cutOff ? 0 : margin) - halfH };
  return { cx, cy: cyByRow[spot.row], dw, dh, tilt: angle };
}

// (x, y, w, h) 컷의 spot 자리에 친구를 그린다
function drawBuddy(ctx, cutout, spot, tilt, x, y, w, h) {
  const place = buddyPlace(cutout, spot, tilt, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + place.cx, y + place.cy);
  ctx.rotate(place.tilt);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cutout, -place.dw / 2, -place.dh / 2, place.dw, place.dh);
  ctx.restore();
}
