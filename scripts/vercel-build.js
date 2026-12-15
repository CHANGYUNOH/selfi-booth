// Vercel 배포용 빌드 스크립트.
// Vercel 에서는 server.js 가 돌지 않으므로, 로컬의 /api/stickers 가 돌려주는 것과 같은 목록을
// 배포 시점에 stickers.json 으로 만들어 둔다. (vercel.json 이 /api/stickers 를 이 파일로 연결한다)
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const STICKER_DIR = path.join(ROOT, 'assets', 'stickers');
const STICKER_EXT = ['.png', '.jpg', '.jpeg', '.webp'];

let names = [];
try {
  names = fs.readdirSync(STICKER_DIR);
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
  console.warn('assets/stickers 폴더가 없어 빈 목록으로 배포합니다 (기본 캐릭터가 쓰입니다).');
}

// server.js 의 listStickers 와 같은 규칙
const list = names
  .filter((n) => STICKER_EXT.includes(path.extname(n).toLowerCase()))
  .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
  .map((n) => 'assets/stickers/' + encodeURIComponent(n));

fs.writeFileSync(path.join(ROOT, 'stickers.json'), JSON.stringify(list));
console.log(`stickers.json 생성: 스티커 ${list.length}개`);
