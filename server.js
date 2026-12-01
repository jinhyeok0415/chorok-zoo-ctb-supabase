/*
 * 로컬 확인용 정적 서버
 *
 * 이 버전은 실시간 중계를 Supabase가 맡아서, 서버가 하는 일은 public/ 폴더의 파일을
 * 보여 주는 것뿐이에요. (GitHub Pages에 올릴 때는 이 서버가 필요 없어요.)
 * 수업 전에 설정이 잘 됐는지 확인하거나, 교실 와이파이로 접속할 때 쓰세요.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');

const app = express();
app.use(express.static(PUBLIC));

function lanAddresses() {
  const list = [];
  for (const [name, infos] of Object.entries(os.networkInterfaces())) {
    for (const info of infos || []) {
      const v4 = info.family === 'IPv4' || info.family === 4;
      if (v4 && !info.internal) list.push({ name, address: info.address });
    }
  }
  return list;
}

function supabaseConfigured() {
  try {
    const text = fs.readFileSync(path.join(PUBLIC, 'config.js'), 'utf8');
    const url = /SUPABASE_URL\s*:\s*'([^']*)'/.exec(text);
    const key = /SUPABASE_KEY\s*:\s*'([^']*)'/.exec(text);
    const k = key ? key[1].trim() : '';
    return { url: Boolean(url && url[1].trim()), key: Boolean(k), secretKey: /^sb_secret_/.test(k) || (k.startsWith('eyJ') && isServiceRoleJwt(k)) };
  } catch (_) {
    return { url: false, key: false, secretKey: false };
  }
}

// 옛 방식 키(JWT)는 가운데 부분에 role 이 들어 있어요. service_role 이면 공개하면 안 돼요.
function isServiceRoleJwt(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
    return payload.role === 'service_role';
  } catch (_) {
    return false;
  }
}

app.listen(PORT, '0.0.0.0', () => {
  const cfg = supabaseConfigured();
  console.log('');
  console.log('  초록숲 동물원 (Supabase 버전) 이 켜졌어요!');
  console.log('');
  console.log(`  이 컴퓨터에서 접속:   http://localhost:${PORT}`);
  console.log(`  실시간 연결 점검:     http://localhost:${PORT}/realtime-check.html`);
  const addrs = lanAddresses();
  if (addrs.length) {
    console.log('  같은 와이파이의 다른 기기에서 접속:');
    for (const a of addrs) console.log(`    http://${a.address}:${PORT}   (${a.name})`);
  }
  console.log('');
  if (cfg.secretKey) {
    console.log('  [중요] public/config.js 의 SUPABASE_KEY 가 secret(또는 service_role) 키예요!');
    console.log('         그 키는 브라우저에 공개되면 안 돼요. 공개용(publishable/anon) 키로 바꿔 주세요.');
  } else if (!cfg.url || !cfg.key) {
    console.log('  [안내] public/config.js 에 Supabase 정보(SUPABASE_URL, SUPABASE_KEY)가 비어 있어요.');
    console.log('         비어 있으면 사이트는 열리지만 실시간 커서는 보이지 않아요. SUPABASE_SETUP.md 를 따라 채워 주세요.');
  } else {
    console.log('  [확인] public/config.js 에 Supabase 정보가 들어 있어요. 점검 페이지에서 연결을 확인해 보세요.');
  }
  console.log('');
  console.log('  끄려면 Ctrl + C 를 누르세요.');
  console.log('');
});
