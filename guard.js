// 개발자 도구 사용 억제 (억제 수준의 방어: 완전한 차단은 브라우저에서 불가능)
(function () {
  'use strict';

  var block = function (e) { e.preventDefault(); e.stopPropagation(); return false; };

  // 우클릭 메뉴(검사) 차단
  document.addEventListener('contextmenu', block, true);

  // 단축키 차단: F12, Ctrl+Shift+I/J/C/K, Ctrl+U, Ctrl+S, Cmd+Opt+I/J/C/U
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    var ctrl = e.ctrlKey || e.metaKey;
    if (
      e.key === 'F12' ||
      (ctrl && e.shiftKey && ['i', 'j', 'c', 'k'].indexOf(k) !== -1) ||
      (ctrl && e.altKey && ['i', 'j', 'c', 'u'].indexOf(k) !== -1) ||
      (ctrl && (k === 'u' || k === 's'))
    ) {
      return block(e);
    }
  }, true);

  // 개발자 도구가 열려 있는지 창 크기 차이로 감지 → 화면 가림
  var cover;
  function setCover(on) {
    if (on && !cover) {
      cover = document.createElement('div');
      cover.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;background:#fff;color:#333;' +
        'display:flex;align-items:center;justify-content:center;font:600 18px sans-serif;text-align:center;padding:24px';
      cover.textContent = '개발자 도구를 닫아주세요.';
      document.documentElement.appendChild(cover);
    } else if (!on && cover) {
      cover.remove();
      cover = null;
    }
  }
  // 감지되면 사이트 종료: 탭 닫기 시도 → 안 되면 빈 페이지로 이동
  function shutdown() {
    try { document.documentElement.innerHTML = ''; } catch (e) {}
    try { window.close(); } catch (e) {}
    location.replace('about:blank');
  }
  setInterval(function () {
    var open =
      window.outerWidth - window.innerWidth > 160 ||
      window.outerHeight - window.innerHeight > 200;
    if (open) shutdown();
  }, 700);
})();
