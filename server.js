// 포토부스용 로컬 서버 (추가 설치 없이 node 만으로 동작)
//  - 부스 화면: 이 PC(http://localhost)에서만 열린다.
//  - 사진 받기: 같은 와이파이의 휴대폰이 QR 주소(/p/<id>)로 접속해 사진을 내려받는다.
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PHOTO_DIR = path.join(ROOT, 'photos');
const PORT = Number(process.env.PORT) || 8317;
// 사진 보관 시간(시간). 지나면 자동 삭제. 0 이면 지우지 않는다.
const TTL_HOURS = process.env.PHOTO_TTL_HOURS !== undefined ? Number(process.env.PHOTO_TTL_HOURS) : 24;
const MAX_UPLOAD = 15 * 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_-]{8}$/;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

// 직접 준비한 스티커 이미지를 넣는 폴더 (있으면 기본 캐릭터 대신 쓰인다)
const STICKER_DIR = path.join(ROOT, 'assets', 'stickers');
const STICKER_EXT = ['.png', '.jpg', '.jpeg', '.webp'];

fs.mkdirSync(PHOTO_DIR, { recursive: true });
fs.mkdirSync(STICKER_DIR, { recursive: true });

function listStickers(res) {
  fs.readdir(STICKER_DIR, (err, names) => {
    if (err) {
      console.error('스티커 폴더를 읽지 못했습니다:', err.message);
      send(res, 500, 'Sticker folder error');
      return;
    }
    const list = names
      .filter((n) => STICKER_EXT.includes(path.extname(n).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
      .map((n) => 'assets/stickers/' + encodeURIComponent(n));
    send(res, 200, JSON.stringify(list), 'application/json; charset=utf-8');
  });
}

/* ---------- 네트워크 주소 ---------- */

// 휴대폰이 접속할 이 PC 의 주소. 여러 개면 공유기 대역(192.168 / 10 / 172.16~31)을 우선한다.
// 잘못 잡히면 BOOTH_HOST 환경 변수로 직접 지정할 수 있다. 예) set BOOTH_HOST=192.168.0.10
function lanAddress() {
  if (process.env.BOOTH_HOST) return process.env.BOOTH_HOST;
  const found = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) found.push(a.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  found.sort((a, b) => rank(a) - rank(b));
  return found[0] || null;
}

function isLoopback(req) {
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

// 부스 화면을 열 수 있는 다른 PC 의 주소 목록. 예) set BOOTH_ALLOW=192.168.10.222,192.168.10.50
// 비워 두면 이 PC(localhost)에서만 부스 화면이 열린다. * 를 넣으면 같은 네트워크의 모든 기기에 연다(테스트용).
const ALLOW = (process.env.BOOTH_ALLOW || '').split(',').map((s) => s.trim()).filter(Boolean);

function isTrusted(req) {
  if (isLoopback(req)) return true;
  const a = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return ALLOW.includes('*') || ALLOW.includes(a);
}

/* ---------- 사진 보관 ---------- */

function cleanupPhotos() {
  if (!(TTL_HOURS > 0)) return;
  const limit = Date.now() - TTL_HOURS * 3600 * 1000;
  let names;
  try {
    names = fs.readdirSync(PHOTO_DIR);
  } catch (err) {
    console.error('사진 폴더를 읽지 못했습니다:', err.message);
    return;
  }
  for (const name of names) {
    if (!name.endsWith('.jpg')) continue;
    const file = path.join(PHOTO_DIR, name);
    try {
      if (fs.statSync(file).mtimeMs < limit) fs.unlinkSync(file);
    } catch (err) {
      console.error('오래된 사진을 지우지 못했습니다:', name, err.message);
    }
  }
}

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(body);
}

function handleUpload(req, res) {
  // 다른 웹사이트가 이 PC 의 브라우저를 통해 몰래 올리는 것을 막는다
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}`) {
    send(res, 403, 'Forbidden');
    return;
  }
  const chunks = [];
  let size = 0;
  let aborted = false;
  req.on('data', (c) => {
    if (aborted) return;
    size += c.length;
    if (size > MAX_UPLOAD) {
      aborted = true;
      send(res, 413, 'Too large');
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on('error', (err) => console.error('업로드 수신 오류:', err.message));
  req.on('end', () => {
    if (aborted) return;
    const buf = Buffer.concat(chunks);
    const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (!isJpeg) {
      send(res, 400, 'JPEG only');
      return;
    }
    const id = crypto.randomBytes(6).toString('base64url');
    fs.writeFile(path.join(PHOTO_DIR, id + '.jpg'), buf, (err) => {
      if (err) {
        console.error('사진 저장 실패:', err.message);
        send(res, 500, 'Save failed');
        return;
      }
      const host = lanAddress();
      const url = `http://${host || 'localhost'}:${PORT}/p/${id}`;
      send(res, 200, JSON.stringify({ id, url, lan: Boolean(host) }), 'application/json; charset=utf-8');
    });
  });
}

// 휴대폰에서 열리는 사진 받기 페이지
function photoPage(id) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>포토부스 사진</title>
<style>
  body { margin: 0; padding: 20px 16px 40px; background: linear-gradient(#ffd9e0, #ffeef0 50%, #e4f5ec); min-height: 100vh;
         box-sizing: border-box; color: #6b4a3a; text-align: center;
         font-family: "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif; }
  h1 { font-size: 1.5rem; color: #f2788c; margin: 0 0 14px; }
  img { max-width: 100%; max-height: 68vh; border: 3px solid #6b4a3a; border-radius: 10px; box-shadow: 5px 6px 0 #6b4a3a; background: #fff; }
  a.btn { display: block; margin: 24px auto 12px; max-width: 320px; padding: 15px; border-radius: 999px;
          background: #ffb7c5; border: 3px solid #6b4a3a; box-shadow: 0 5px 0 #6b4a3a;
          color: #6b4a3a; font-size: 1.15rem; font-weight: 700; text-decoration: none; }
  p { opacity: .85; font-size: .9rem; line-height: 1.5; margin: 6px 0; }
</style>
</head>
<body>
  <h1>🎄 Merry Christmas 🎄</h1>
  <img src="/photos/${id}.jpg" alt="포토부스에서 찍은 사진">
  <a class="btn" href="/photos/${id}.jpg?dl=1" download="photobooth-${id}.jpg">사진 저장하기</a>
  <p>버튼이 안 되면 사진을 길게 눌러 <b>사진 앱에 저장</b>을 선택하세요.</p>
</body>
</html>`;
}

function servePhoto(res, id, asDownload) {
  fs.readFile(path.join(PHOTO_DIR, id + '.jpg'), (err, data) => {
    if (err) {
      send(res, 404, '사진을 찾을 수 없습니다. 보관 기간이 지났을 수 있어요.');
      return;
    }
    const extra = asDownload ? { 'Content-Disposition': `attachment; filename="photobooth-${id}.jpg"` } : {};
    send(res, 200, data, 'image/jpeg', extra);
  });
}

function serveStatic(res, urlPath) {
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const file = path.join(ROOT, urlPath);
  // 프로젝트 폴더 밖의 파일, 보관 중인 사진 폴더는 여기서 내보내지 않는다
  const inside = file.startsWith(ROOT + path.sep) && !file.startsWith(PHOTO_DIR + path.sep);
  if (!inside || !TYPES[path.extname(file).toLowerCase()]) {
    send(res, 404, 'Not found');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      send(res, 404, 'Not found');
      return;
    }
    send(res, 200, data, TYPES[path.extname(file).toLowerCase()], { 'Cache-Control': 'no-cache' });
  });
}

const server = http.createServer((req, res) => {
  let url;
  let urlPath;
  try {
    url = new URL(req.url, 'http://localhost');
    urlPath = decodeURIComponent(url.pathname);
  } catch (e) {
    send(res, 400, 'Bad request');
    return;
  }

  // 누구나(같은 네트워크의 휴대폰 포함): 사진 받기 페이지와 사진 파일
  if (req.method === 'GET' || req.method === 'HEAD') {
    let m = /^\/p\/([^/]+)$/.exec(urlPath);
    if (m && ID_RE.test(m[1])) {
      if (fs.existsSync(path.join(PHOTO_DIR, m[1] + '.jpg'))) send(res, 200, photoPage(m[1]), 'text/html; charset=utf-8');
      else send(res, 404, '사진을 찾을 수 없습니다. 보관 기간이 지났을 수 있어요.');
      return;
    }
    m = /^\/photos\/([^/]+)\.jpg$/.exec(urlPath);
    if (m && ID_RE.test(m[1])) {
      servePhoto(res, m[1], url.searchParams.has('dl'));
      return;
    }
  }

  // 그 밖의 모든 것(부스 화면, 사진 올리기)은 이 PC 와 BOOTH_ALLOW 에 적힌 PC 에서만
  if (!isTrusted(req)) {
    send(res, 403, 'Forbidden');
    return;
  }
  if (req.method === 'POST' && urlPath === '/api/photos') {
    handleUpload(req, res);
    return;
  }
  // 화면이 "QR 전송을 받아 줄 부스 서버가 있는지" 확인하는 주소 (정적 호스팅에는 없다)
  if (req.method === 'GET' && urlPath === '/api/booth') {
    send(res, 200, JSON.stringify({ qr: true }), 'application/json; charset=utf-8');
    return;
  }
  if (req.method === 'GET' && urlPath === '/api/stickers') {
    listStickers(res);
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(res, urlPath);
    return;
  }
  send(res, 405, 'Method not allowed');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`포트 ${PORT} 가 이미 사용 중입니다. 이미 실행 중인 포토부스가 있는지 확인해 주세요.`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

cleanupPhotos();
setInterval(cleanupPhotos, 30 * 60 * 1000).unref();

// 휴대폰이 접속할 수 있도록 모든 네트워크 주소에서 연다 (부스 화면 자체는 위에서 이 PC 로 제한)
server.listen(PORT, '0.0.0.0', () => {
  const host = lanAddress();
  console.log(`포토부스 실행 중: http://localhost:${PORT}`);
  console.log(host ? `휴대폰 사진 받기 주소: http://${host}:${PORT}/p/...` : '경고: 네트워크 주소를 찾지 못했습니다. 와이파이 연결을 확인해 주세요.');
  if (ALLOW.length) console.log(`부스 화면 접속 허용: ${ALLOW.join(', ')} → http://${host || 'localhost'}:${PORT}`);
  console.log(TTL_HOURS > 0 ? `사진은 photos 폴더에 ${TTL_HOURS}시간 보관 후 자동 삭제됩니다.` : '사진은 photos 폴더에 계속 보관됩니다.');
  console.log('끝내려면 이 창에서 Ctrl+C 를 누르세요.');
});
