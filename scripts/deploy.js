/*
 * GitHub Pages 배포: public/ 폴더의 내용을 gh-pages 브랜치로 올려요.
 *
 *   npm run deploy
 *
 * - 이 컴퓨터에 설정된 git 로그인(git push 할 때 쓰는 것)을 그대로 써요.
 * - main 브랜치의 기록은 건드리지 않아요. gh-pages 브랜치는 배포할 때마다 새로 만들어져요.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');

function git(args, cwd) {
  return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
}
function fail(msg) {
  console.error('\n[배포 중단] ' + msg + '\n');
  process.exit(1);
}

// 1) 보내기 전에 안전 점검
let config = '';
try { config = fs.readFileSync(path.join(pub, 'config.js'), 'utf8'); } catch (_) { fail('public/config.js 를 찾을 수 없어요.'); }
if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(config)) fail('public/config.js 에 secret 키가 들어 있어요! 공개용(publishable) 키로 바꾼 뒤 다시 실행하세요.');
const key = /SUPABASE_KEY\s*:\s*'([^']*)'/.exec(config);
if (key && key[1].startsWith('eyJ')) {
  try {
    const role = JSON.parse(Buffer.from(key[1].split('.')[1], 'base64url').toString('utf8')).role;
    if (role === 'service_role') fail('public/config.js 에 service_role 키가 들어 있어요! 공개용 키로 바꾼 뒤 다시 실행하세요.');
  } catch (_) { /* 읽을 수 없으면 그냥 통과 */ }
}
if (!/SUPABASE_URL\s*:\s*'[^']+'/.test(config) || !key || !key[1]) {
  console.warn('[주의] public/config.js 에 Supabase 정보가 비어 있어요. 배포는 되지만 실시간 커서는 보이지 않아요.');
}

// 2) 저장소 정보
let remote;
try { remote = git(['remote', 'get-url', 'origin'], root); } catch (_) { fail('git remote(origin)가 없어요. SUPABASE_SETUP.md 7단계를 먼저 따라 하세요.'); }
const name = git(['config', 'user.name'], root) || 'deploy';
const email = git(['config', 'user.email'], root) || 'deploy@users.noreply.github.com';
const last = git(['log', '-1', '--pretty=%h %s'], root);

// 3) public/ 을 임시 폴더로 복사해 새 저장소로 만든 뒤 gh-pages 로 올려요
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ctb-pages-'));
try {
  fs.cpSync(pub, tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
  git(['init', '-q', '-b', 'gh-pages'], tmp);
  git(['config', 'core.autocrlf', 'false'], tmp);
  git(['config', 'user.name', name], tmp);
  git(['config', 'user.email', email], tmp);
  git(['add', '-A'], tmp);
  git(['commit', '-q', '-m', `배포: ${last}`], tmp);
  console.log(`gh-pages 브랜치로 올리는 중… (${remote})`);
  git(['push', '--force', remote, 'HEAD:gh-pages'], tmp);
  console.log('\n[완료] gh-pages 브랜치에 올렸어요. 1~2분 뒤 사이트에 반영돼요.');
} catch (e) {
  fail('올리지 못했어요. 위의 git 메시지를 확인하세요. (로그인/권한 문제일 수 있어요)');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
