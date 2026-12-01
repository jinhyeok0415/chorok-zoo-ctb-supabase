# 초록숲 동물원 — CTB(Catch The Bug) 활동 웹사이트 · Supabase 실시간 버전

CTB 활동에서 쓰는 연습용 웹사이트예요. 학생들은 `SPEC.md`(개발 명세서)를 읽고 웹사이트를 직접 사용하면서, 명세서와 다르게 동작하는 곳(결함)을 찾아요.

이 폴더는 **GitHub Pages에 올려서** 쓸 수 있는 버전이에요. 실시간 커서·접속자 표시는 직접 만든 서버 대신 **Supabase Realtime** 이 전달해 줘요.

> 🚀 **처음이라면 [SUPABASE_SETUP.md](SUPABASE_SETUP.md) 를 위에서부터 따라 하세요.** (가입 → 프로젝트 → 키 복사 → 점검 → 배포 → 수업)

| 파일 | 용도 | 학생 배포 |
|---|---|---|
| `SUPABASE_SETUP.md` | Supabase 설정과 배포 따라 하기 | 진행자용 |
| `public/config.js` | **Supabase 주소/키를 넣는 파일** (여기만 채우면 돼요) | — |
| `public/realtime-check.html` | 연결이 되는지 확인하는 점검 페이지 | 진행자용 |
| `SPEC.md` | 개발 명세서 (올바른 기준) | ✅ 배포 |
| `초록숲동물원_개발명세서_요약본.pdf` | 요약본 (10쪽). 웹페이지의 **"명세서 받기"** 버튼으로 학생이 직접 내려받아요 | ✅ 배포 |
| `초록숲동물원_개발명세서_요약본.docx` / `초록숲동물원_개발명세서.docx` | 요약본·전체본 Word 원본 | ✅ 배포 |
| `BUG_ANSWER_KEY.md`, `CTB.md` | 결함 정답표 / 활동 설계 | ❌ 진행자만. `.gitignore` 로 **GitHub에는 올라가지 않아요** |
| `server.js` | 내 컴퓨터에서 확인할 때 쓰는 간단한 서버 (GitHub Pages에는 필요 없어요) | — |
| `public/` | 웹사이트 본체 (이 폴더가 GitHub Pages로 배포돼요) | — |
| `scripts/deploy.js` | `npm run deploy` — `public/` 을 `gh-pages` 브랜치로 올려요 | — |
| `deploy/pages.yml.example` | (선택) GitHub Actions 자동 배포 예시 | — |

---

## 내 컴퓨터에서 실행

```bash
npm install
npm start
```

- 사이트: http://localhost:3000
- 연결 점검: http://localhost:3000/realtime-check.html (창을 2개 열어서 확인)
- 같은 와이파이의 다른 기기: 터미널에 나온 `http://192.168.x.x:3000` 주소
- `public/config.js` 가 비어 있어도 사이트는 열려요. 다만 **실시간 커서만 안 보여요.**

## GitHub Pages로 올리기

[SUPABASE_SETUP.md 의 7단계](SUPABASE_SETUP.md#7단계-github-pages에-올리기) 를 보세요. 요약하면:

1. `public/config.js` 에 Supabase 주소와 **공개용(publishable)** 키를 넣고
2. 코드를 GitHub에 올린 다음 (`git push`)
3. `npm run deploy` 로 `gh-pages` 브랜치에 사이트를 올리고
4. 저장소 **Settings → Pages → Branch: `gh-pages` / (root)** 로 설정하면 끝이에요.

## 모둠별로 방 나누기

주소 뒤에 `?room=1모둠` 처럼 붙이면 같은 방끼리만 서로 보여요. 한 방은 **4~6명**을 권장해요. (이유는 SUPABASE_SETUP.md 의 "꼭 알아야 할 한도")

## 명세서 PDF를 고쳤다면

PDF 파일은 두 곳에 있어요. 루트의 PDF(원본)를 고친 뒤 아래를 실행하면 `public/` 으로 복사돼서 "명세서 받기" 버튼에 반영돼요.

```bash
npm run sync-pdf
```

## 참고

- 글꼴(Pretendard)은 인터넷에서 불러와요. 인터넷이 안 되면 컴퓨터 기본 글꼴로 보여요.
- 예매 내용은 어디에도 저장되지 않아요. 연습용이라 안심하고 눌러 봐도 돼요.
- 아이콘은 [Phosphor Icons](https://phosphoricons.com) (MIT), 실시간 라이브러리는 [supabase-js](https://github.com/supabase/supabase-js) (MIT, `public/vendor/`)를 써요.
- 모든 학생이 한 방에서 커서를 부드럽게 보게 하려면 원래 폴더(`Project_CTB`)의 **Node.js 서버 버전**이 더 맞아요. 이유는 SUPABASE_SETUP.md 부록 B.
