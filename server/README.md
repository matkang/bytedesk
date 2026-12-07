# Coin Desk 24시간 서버 (Supabase)

- 프로젝트: `Coin Desk` (ref `ywpdwcnzkykbbqocgzew`, 서울 ap-northeast-2)
- Edge Function `bd` = 이 폴더의 `index.ts` + `core.ts` + `live.ts`
  - `/bd/tick` 1분마다 pg_cron(`coindesk-tick`)이 부름 — 모의 익절·손절·청산 감시 + 오토 모드(실전 키 맡긴 사람 먼저, 42초 넘으면 남은 사람은 다음 분에)
  - `/bd/watch` 15초마다(`coindesk-watch-live`) — 실전 포지션 진입·종료 → 텔레그램
  - `/bd/act` 앱 명령(로그인 필요, `deleteMe` = 계정 삭제) · `/bd/health`(`commit`, `how`, `backup` = 버전 백업 결과)
  - `/bd/signup`은 닫음(410) — 새 사람은 앱 첫 화면 **Google로 시작하기**
- 서버는 앱 코드(이 저장소 `js/*.js`)를 그대로 씀.
  - 기본: 배포 때 `core.ts`에 import로 묶어 둔 커밋(`BUNDLED`).
  - **자동 따라가기**: 앱과 같이 올라가는 `server.json`(https://matkang.github.io/coindesk/server.json, 안 되면 예전 bytedesk 주소)의 `{"commit": "..."}`가 다르면, 서버가 5분 안에 그 커밋의 앱 코드를 jsDelivr에서 받아 바꿔 씀(다시 배포 안 해도 됨). 받기·실행이 실패하면 묶어 둔 코드 그대로.
  - 앱을 올릴 때: 앱 커밋 → 그 커밋 해시를 `server.json`에 적어 한 번 더 커밋.
  - 확인: `/bd/health` → `commit`, `how`(bundled/remote), `modsErr`. 미리 시험: `/bd/health?try=<커밋 40자>`.
## 여러 사람(로그인·자리)
- 로그인: Supabase Auth — **Google**(PKCE, 앱 `js/cloud.js` `googleStart`/`googleReturn`) + 예전 이메일 계정(형). 같은 이메일이면 Supabase가 한 계정으로 이어 줌.
- 자리: 이메일 확인된 계정을 가입 순서로 앞의 N명만 서버 사용(tick·watch·act). N = `app_secret`의 `max_users`(기본 20). 맨 처음 계정 = 관리자(앱에서 삭제 못 함).
  - 늘리기: `update public.app_secret set value='30' where key='max_users';` (1분 안에 반영)
  - 자리 밖 사람은 act에서 `{code:'full'}` → 앱이 로그아웃하고 이 기기에서만 쓰기로.
  - 사용자 목록 API가 잠깐 안 되면 마지막 목록(없으면 모두 허용)으로 — 자리 확인 때문에 실전이 멈추지 않게.
- 관리자 감시: `app_secret.tick_stat`(JSON: 마지막 1분 처리 ms·사람 수·밀린 수·연속 오류) · 느리면 관리자(맨 처음 계정) 텔레그램 · 같은 사람 5분 연속 오류면 그 사람+관리자 · 관리자 텔레그램 `/admin` → 가입자·자리·오토·실전 키·처리 시간·오류·앱 코드·백업.
- 새 버전 안전장치: 새 앱 코드는 쓰기 전 시험 계산 · 1분 처리 5번 성공 = `app_secret.good_commit` · 새 커밋에서 모두 오류 5번 연속 → good_commit으로 되돌림 + `app_secret.bad_commit` + 관리자 텔레그램(`/health`의 `good`·`rolled`).
- 하루 손실 한도 = 사용자 설정 `auto.dayLossPct`(5~50%, 상한 50%).
- 실전 키 상태 `kv.keyinfo` {expires, chk, warnDay, fail}: 6시간마다 바이비트 `query-api`로 만료일 확인 → 7일 안이면 하루 한 번 알림. 10003/33004 거절 3분 연속 → 오토 끔 + `live_key.enabled=false` + `livesrv.err` + 텔레그램. 새 키를 맡기면 keyinfo 초기화.
- 계정 삭제(`deleteMe`): `live_key` 먼저 지우고 Auth 계정 삭제 → 모든 표가 `ON DELETE CASCADE`로 같이 지워짐.
- Google 켜는 법(대시보드에서 직접):
  1. Google Cloud Console → API 및 서비스 → OAuth 동의 화면(외부, 앱 이름 Coin Desk) → **프로덕션으로 게시**.
  2. 사용자 인증 정보 → OAuth 클라이언트 ID(웹) — 승인된 JavaScript 원본 `https://matkang.github.io`, 승인된 리디렉션 URI `https://ywpdwcnzkykbbqocgzew.supabase.co/auth/v1/callback`.
  3. Supabase → Authentication → Sign In / Providers → Google 켜고 Client ID·Secret 붙여넣기 · "Allow new users to sign up" 켜 둠.
  4. Supabase → Authentication → URL Configuration → Site URL `https://matkang.github.io/coindesk/`, Redirect URLs에 같은 주소 추가(3.5.0 전 주소 `/bytedesk/`도 남겨 둠).

- 저장: `public.kv` (사용자별 settings, paper, run, logs, tags, meets, prefs, beat)
- 끝난 거래: `public.trades` (모의·실전, 개수 제한 없음) · 합계는 `trade_stats(mode, since)`
- 텔레그램: `public.notify` (봇 토큰·채팅방, 알림 종류). 서버가 5분 넘게 멈추면 `coindesk-watch` 크론이 알림.
- 백업: `coindesk-backup` 크론이 매일 03:07(한국) `public.kv_backup`에 통째로(14일 보관).
  - 되살리기 예: `update public.kv k set value=b.value, rev=k.rev+1 from public.kv_backup b where b.day='2026-12-04' and b.user_id=k.user_id and b.key=k.key and k.key='paper';`

- 버전별 백업:
  - 서버: 새 커밋을 처음 쓸 때 그 커밋의 글자 파일(앱·서버 코드, 테스트·그림 제외)을 `public.app_versions`(commit, version, at, files)에 보관. `/bd/health`의 `backup`에 결과.
    - 꺼내 보기: `select version, at, commit from public.app_versions order by at desc;` · 파일 하나: `select files->>'js/app.js' from public.app_versions where version='3.0.0';`
  - GitHub: `main`에 올라갈 때마다 Action(`.github/workflows/version-backup.yml`)이 `v<VERSION>` 태그 + Release를 만듦(이미 있으면 건너뜀). 처음 한 번 `v2.9.8`도 만듦.

## 되돌리기
- 앱을 예전 버전으로: `git checkout v2.9.8 -- js index.html app.css sw.js` 처럼 태그에서 꺼내 새 버전으로 올림(또는 `app_versions` 파일에서 꺼냄).
- 앱: 서버 작업 전 1.10.0은 예전 저장소 matkang/goldbot의 `backup-bytedesk-v1.10.0` 브랜치 · `bytedesk-backup/` 폴더(https://matkang.github.io/goldbot/bytedesk-backup/).
- 서버 멈추기: SQL `select cron.unschedule('coindesk-tick');`
