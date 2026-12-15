'use strict';

/* QR 코드 생성기 (외부 라이브러리 없이 동작)
   바이트 모드, 오류 복원 수준 M, 버전 1~6 (최대 134바이트) — 사진 주소처럼 짧은 글자용.
   사용: const qr = makeQr('http://...'); qr.size, qr.isDark(x, y) */
(function () {
  // 버전별(1~6) 수준 M 의 블록당 오류 복원 코드워드 수 / 블록 수 / 정렬 패턴 위치
  const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16];
  const BLOCKS = [0, 1, 1, 1, 2, 2, 4];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34]];
  const MAX_VERSION = 6;

  function totalCodewords(v) {
    let raw = (16 * v + 128) * v + 64;
    if (v >= 2) raw -= 25; // 버전 2~6 은 정렬 패턴 1개
    return Math.floor(raw / 8);
  }

  function dataCodewords(v) {
    return totalCodewords(v) - EC_PER_BLOCK[v] * BLOCKS[v];
  }

  /* ----- 리드-솔로몬 (GF(256), 0x11D) ----- */
  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsDivisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 2);
    }
    return result;
  }

  function rsRemainder(data, divisor) {
    const result = new Array(divisor.length).fill(0);
    for (const b of data) {
      const factor = b ^ result.shift();
      result.push(0);
      for (let i = 0; i < divisor.length; i++) result[i] ^= gfMul(divisor[i], factor);
    }
    return result;
  }

  /* ----- 데이터 → 코드워드 ----- */
  function buildCodewords(bytes, v) {
    const capacity = dataCodewords(v);
    const bits = [];
    const push = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    push(0b0100, 4); // 바이트 모드
    push(bytes.length, 8);
    for (const b of bytes) push(b, 8);
    push(0, Math.min(4, capacity * 8 - bits.length)); // 종료 표시
    while (bits.length % 8) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

    // 블록으로 나눠 오류 복원 코드를 붙이고 번갈아 섞는다 (버전 1~6·수준 M 은 블록 크기가 모두 같다)
    const numBlocks = BLOCKS[v];
    const blockLen = capacity / numBlocks;
    const divisor = rsDivisor(EC_PER_BLOCK[v]);
    const dataBlocks = [];
    const ecBlocks = [];
    for (let i = 0; i < numBlocks; i++) {
      const block = data.slice(i * blockLen, (i + 1) * blockLen);
      dataBlocks.push(block);
      ecBlocks.push(rsRemainder(block, divisor));
    }
    const out = [];
    for (let i = 0; i < blockLen; i++) for (const b of dataBlocks) out.push(b[i]);
    for (let i = 0; i < EC_PER_BLOCK[v]; i++) for (const b of ecBlocks) out.push(b[i]);
    return out;
  }

  /* ----- 모듈 배치 ----- */
  const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x, y) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];

  function buildMatrix(codewords, v, mask) {
    const size = v * 4 + 17;
    const dark = Array.from({ length: size }, () => new Array(size).fill(false));
    const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, d) => {
      dark[y][x] = d;
      fixed[y][x] = true;
    };

    // 타이밍 패턴
    for (let i = 0; i < size; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    // 위치 찾기 패턴 (세 모서리) + 둘레 여백
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || x >= size || y < 0 || y >= size) continue;
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          set(x, y, dist !== 2 && dist !== 4);
        }
      }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    // 정렬 패턴
    const pos = ALIGN[v];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const corner = (i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0);
        if (corner) continue;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }
    // 형식 정보 (수준 M = 00, 마스크 번호) — BCH(15,5)
    const fmtData = (0b00 << 3) | mask;
    let rem = fmtData;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmt = ((fmtData << 10) | rem) ^ 0x5412;
    const bit = (i) => ((fmt >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true); // 항상 검은 모듈

    // 데이터: 오른쪽 아래부터 두 칸 폭으로 지그재그
    let i = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (fixed[y][x]) continue;
          let d = false;
          if (i < totalBits) {
            d = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
            i++;
          }
          dark[y][x] = d !== MASKS[mask](x, y);
        }
      }
    }
    return dark;
  }

  // 마스크 고르기용 감점 (같은 색 줄 / 2×2 덩어리 / 흑백 비율)
  function penalty(m) {
    const size = m.length;
    let score = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let a = 0; a < size; a++) {
        let run = 1;
        for (let b = 1; b < size; b++) {
          const cur = pass ? m[b][a] : m[a][b];
          const prev = pass ? m[b - 1][a] : m[a][b - 1];
          if (cur === prev) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score++;
          } else {
            run = 1;
          }
        }
      }
    }
    let darkCount = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (m[y][x]) darkCount++;
        if (x + 1 < size && y + 1 < size && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
      }
    }
    score += Math.floor(Math.abs((darkCount * 100) / (size * size) - 50) / 5) * 10;
    return score;
  }

  function makeQr(text, forceMask) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1;
    while (v <= MAX_VERSION && dataCodewords(v) * 8 < 12 + bytes.length * 8) v++;
    if (v > MAX_VERSION) throw new Error('QR 로 만들기에는 주소가 너무 깁니다');
    const codewords = buildCodewords(bytes, v);

    let best = null;
    let bestMask = 0;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      if (forceMask !== undefined && mask !== forceMask) continue;
      const m = buildMatrix(codewords, v, mask);
      const s = penalty(m);
      if (s < bestScore) {
        best = m;
        bestMask = mask;
        bestScore = s;
      }
    }
    return { size: best.length, version: v, mask: bestMask, isDark: (x, y) => best[y][x] };
  }

  window.makeQr = makeQr;
})();
