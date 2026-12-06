/*
 * 실시간 커서 설정 (Supabase)
 *
 * 1) SUPABASE_URL 과 SUPABASE_KEY 를 아래 따옴표 안에 붙여 넣으세요.
 *    - 어디서 찾는지는 SUPABASE_SETUP.md 의 "3단계"를 보세요.
 *    - SUPABASE_KEY 는 반드시 "공개용(publishable / anon)" 키여야 해요.
 *      sb_secret_... 으로 시작하는 secret 키나 service_role 키는 절대 넣으면 안 돼요!
 * 2) 저장하고 페이지를 새로고침하면 돼요.
 *
 * 이 파일은 브라우저로 그대로 내려가요. 공개용 키는 그래도 안전하게 설계된 키예요.
 */
window.CTB_CONFIG = {
  // 예: 'https://abcdefghijklmnop.supabase.co'
  SUPABASE_URL: 'https://kwegtlydxnelxvlbckis.supabase.co',

  // 예: 'sb_publishable_xxxxxxxxxxxxxxxxxxxx'  (옛 이름: anon 키, 'eyJ...' 로 시작)
  SUPABASE_KEY: 'sb_publishable_0d452I-ki6XEYF4tMf_saA_T2TmUjUs',

  // 기본 방 이름. 주소 뒤에 ?room=1모둠 처럼 붙이면 그 방으로 들어가요.
  // 같은 방 이름끼리만 서로의 커서가 보여요.
  ROOM: 'zoo',

  // 이 방이 1초에 쓸 수 있는 실시간 메시지 수 (무료 플랜 한도는 프로젝트 전체 100개/초).
  // 방이 여러 개이거나 인원이 많으면 낮추세요. 낮출수록 커서가 더 띄엄띄엄 움직여요.
  EVENT_BUDGET: 30,
};
