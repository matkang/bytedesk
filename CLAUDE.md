# Coin Desk (예전 이름: 바이트데스크)

바이비트 코인 선물 자동매매 PWA. 3.4.0(2026-12-06)에 화면 이름을 바이트데스크 → **Coin Desk**로, 3.5.0(2026-12-07)에 **주소·저장소까지** 바꿈: 저장소 `matkang/coindesk`(예전 `matkang/bytedesk` — 깃허브가 옮겨 줌), 앱 주소 https://matkang.github.io/coindesk/ (GitHub Pages가 이 저장소 `main`의 맨 위를 그대로 내보냄), 크론 `coindesk-*`, sw 캐시 `cd-<버전>@<주소>`(주소마다 따로 — 예전 주소에 설치된 앱 저장본을 안 지움), 아이콘 픽셀 금화(Gold Desk 그림 느낌). 3.5.1에서 예전 주소 안내 띠(`movedCheck`)·예전 저장소 이름 받기(`REPOS`의 `bytedesk`)를 지우고, sw가 예전 저장본(`bd-*`, `cd-*@/bytedesk/`)을 지움. 주문 이름표(`orderLinkId`)는 `cd-`. 같은 사이트(matkang.github.io)라 로그인·IDB·localStorage는 두 주소가 같이 씀. **일부러 안 바꾼 안쪽 이름**(바꾸면 오토·포지션·데이터가 흔들림): 기기 저장소 `store.js DB 'bytedesk'`(바꾸면 기기 데이터 못 읽음), 오토 잠금 `bytedesk-engine`(예전 주소 앱과 새 주소 앱이 같은 잠금을 써야 오토가 두 번 안 돎), 기기 연동 파일 `bytedesk-sync.json`, 실전 키 암호 salt `bytedesk-live-key-v1`(바꾸면 맡긴 키 못 풂), 함수 이름 `bd`(텔레그램 웹훅 주소). 서버 `core.ts`는 `REPOS = ['coindesk']`(server.json·jsDelivr·파일 목록). 바꾸기 전 백업: git 번들 + DB `backup_rename` 스키마(kv·live_key·app_secret·notify·cron_job, 2026-12-07) + 태그 `v3.4.12`.
(2026-12-05까지는 matkang/goldbot 저장소의 `bytedesk/` 폴더였음 — 거기는 예전 주소 안내 페이지.)

사용자는 "형". 대답·UI 문구·코드 주석은 모두 한국어로, 쉬운 말로 써요.

# 구조

| 폴더 | 내용 |
|---|---|
| (맨 위) | 앱(바닐라 ES 모듈 PWA, 빌드 없음): `index.html`, `app.css`, `sw.js`, `manifest.webmanifest`, `privacy.html`(개인정보·이용 안내 — Google 로그인 설정에도 이 주소), `icons/`, `fonts/` |
| `js/` | `app.js`(화면 전부), `guide.js`(📘 가이드 화면: 시작·API 키·텔레그램·서버·오토·질문·바뀐 점), `engine.js`(오토 모드), `strategy.js`(규칙·설정 기본값 `DEFAULTS`·`merge`), `analysis.js`(회의 판정), `bybit.js`(API), `paper.js`(모의 계좌), `state.js`(전역 상태 `S`·로그·꼬리표 `tags`), `cloud.js`(Supabase 연결), `closewatch.js`(진입·종료 감지), `keyvault.js`(키 암호화 동기화), `officeview.js`(사무실 화면) |
| `server.json` | 서버가 따라갈 앱 커밋 `{"commit": "<sha>"}` |
| `server/` | Supabase Edge Function `bd` 원본(`index.ts`, `core.ts`, `live.ts`) + README |
| `.github/workflows/version-backup.yml` | `main`에 올라갈 때마다 `v<VERSION>` 태그·Release(버전별 백업) |
| `tests/` | Playwright UI 테스트(가짜 바이비트 `mock.py`), 단위 테스트(`*.mjs`), 서버 테스트(`server/live_test.ts`, Deno) |

## 서버(Supabase, 무료 플랜)
- 프로젝트 ref `ywpdwcnzkykbbqocgzew`(서울). Edge Function **`bd`**, `verify_jwt` = false(함수가 직접 로그인 확인).
- 크론: `coindesk-tick`(1분, 모의·오토·실전) · `coindesk-watch-live`(15초, 실전 포지션 감시 → 텔레그램) · `coindesk-watch`(서버 멈춤 알림) · `coindesk-backup`(매일 03:07 KST). (3.5.0 전 이름 `bytedesk-*`)
- 서버는 **앱 코드를 그대로** 씀: `core.ts`의 `loadCommit`이 `server.json` 커밋의 `js/*.js`를 jsDelivr(`gh/matkang/coindesk@커밋`)에서 받아 `toFactory`로 실행(원격 동적 import는 Supabase에서 안 됨). 쓰기 전 가짜 봉으로 시험 계산(`smokeTest`), 실패하면 쓰던 코드 그대로.
- 새 버전 자동 되돌림: 1분 처리 5번 성공한 커밋 = `app_secret.good_commit`. 새 커밋에서 1분 처리가 **모두 오류로 5번 연속**이면 good_commit으로 되돌리고 `app_secret.bad_commit`에 기록 + 관리자 텔레그램. server.json에 다른(고친) 커밋을 올리면 다시 따라감.
- 로그인: **Google**(Supabase Auth PKCE) + 예전 이메일 계정(형). `/bd/signup`은 닫힘. 처음 여는 사람은 첫 화면(동의 + Google로 시작 / 로그인 없이 이 기기에서만).
- 자리: 가입 순서 앞의 N명(`app_secret.max_users`, 기본 20)만 서버 사용 · 맨 처음 계정 = 관리자. 계정 삭제 = act `deleteMe`.
- 관리자 감시: tick이 `app_secret.tick_stat`(처리 시간·밀린 사람·연속 오류)을 남김 → 35초 넘거나 밀리면 관리자 텔레그램(1시간에 한 번), 같은 사람 5분 연속 오류면 그 사람+관리자(6시간에 한 번). 관리자 텔레그램 `/admin` = 상태 보고.
- 매일 9시(KST) 텔레그램 '어제 성적'(`live.ts dailySummary`·`dailyText`, 3.4.1~): 모의·실전 **따로 한 통씩**(3.4.2~), 같은 모양 — `📊 [모의]/[실전] 어제(MM/DD) 성적` · `거래·승패·손익` 줄 · `잔고·열린 포지션·오토` 줄. 실전 칸은 서버에 실전 키가 있거나 어제 실전 거래가 있을 때만, 잔고는 바이비트 USDT `walletBalance`(평가 손익 빼고, 모의 잔고와 같은 뜻).
- 실전 키 상태 `kv.keyinfo`(만료일·거절 횟수): 만료 7일 전 하루 한 번 알림 · 바이비트가 10003/33004로 3분 연속 거절하면 서버 실전 멈춤 + 알림.
- 표: `kv`(사용자별 settings·paper·run·logs·tags·meets·prefs·livepos·livesrv·liveguard, `rev`로 동시 수정 막음), `trades`(+ RPC `trade_stats`, `margin` 포함), `notify`(텔레그램), `live_key`(서버가 맡은 실전 키, 서비스 키로 AES-GCM), `kv_backup`, `app_secret`, `app_versions`(커밋별 코드 백업).
- 실전 안전장치(`live.ts`): 5개 코인만 · 레버리지 `strategy.LIMITS.maxLev`(30) · 한 번 증거금 잔고 50% · 하루 **매매** 손실 한도(설정 `auto.dayLossPct` 5~50%, 서버 상한 50% · 출금·입금은 손실 아님) · 텔레그램 `/stop`.
- 오토 실행 시간 `auto.hours` 0 = 끄기 전까지 계속(`run.until` 0). 서버가 돌리는 오토는 기기가 꺼져 있어도 계속.
- 회의 판정(`analysis.js`) = 보고서 점수 합계: 기술×1.2 + 시장 체력×0.8 + 이슈×0.6 + 심리×0.6 + 토론×0.5(+진입 규칙 신호 ±1.5), ±1.5 넘으면 롱/숏, 위원회가 걱정 2개↑ + 확신도 75% 미만이면 관망. 3.2.0의 '추세 눌림'(하루 약 3번만 진입)은 형이 진입이 너무 적다고 해서 3.3.0에서 되돌림 — 회의 추가 매수도 예전처럼(확신도 75% + 2번 연속), 회의 판정 확신도 75% 미만은 '약한 신호'. 새 사용자 코인 5개 기본은 그대로.
- 손실 브레이크(`engine.js`, 모의·실전·기기·서버 같음): 오토 거래가 `auto.lossStreak`(기본 3)번 연속 손실이면 `auto.lossPauseH`(기본 2)시간 새 진입만 쉼(`run.pauseUntil`). 걸리면 화면 알림(`app.js brakeAlert`, 기기마다 한 번) + 텔레그램(`core.ts brakeAlert`, `notify.sent`의 `brake|시각`으로 한 번). 오토 카드 "손실 브레이크 풀기" = `engine.releaseBrake`.
- 프로 기능(`settings.pro`, 3.3.0~, 화면 `#pro` = `app.js RENDER.pro`): `stormOn`(폭풍이면 1차 비중 `stormFirstCut`% 줄임 — `strategy.firstPctFor`, `engine.open0`(규칙·회의만 모드)·앱 백테스트. 예전 `pro.on`의 폭풍 줄임과 똑같이: '규칙+회의' 모드의 회의 진입(`openOffice0`)은 줄이지 않음 — 형이 진입량이 줄어드는 걸 싫어함. 예전 `pro.on`이 켜져 있던 사람은 켜진 채로 옮김) · `addSpeed`(BTC 15분 흐름이 같은 방향이면 추가 진입 간격 절반, 기본 끔) · `web`(거미줄 진입: 1차를 `webN`칸으로 나눠 첫 칸만, `engine.webFill`이 15초 점검/서버 1분마다 `strategy.webWant`대로 채움 — 밀린 만큼 · 5분 뒤 평단에 유리하면 전부, 이득은 `run.webStat`, 기본 끔) · `multi`(끄면 한 번에 한 코인, `engine.oneAtATime`) · `news`(뉴스 반영, 3.3.1~, 기본 끔: 켠 사람만 회의 데이터에 뉴스 — 기기 `app.js meetingData`·서버 `index.ts newsArg` → `analysis.newsScore`(최근 12시간 제목 낱말로 좋은/나쁜 뉴스, 차이 2개↑ ±1 · 4개↑ ±2) × `NEWS_W`(0.4)를 판정 합계에 더함, 이슈 분석이 한 줄 더 보고, 못 받으면 뺌. 과거 뉴스 자료가 없어 백테스트 못 함) · `btcStrict`(BTC 뚜렷할 때만, 3.3.2~, 기본 끔: 새 진입(규칙·회의)은 BTC 15분 흐름이 같은 방향으로 뚜렷할 때만 — 애매·반대면 `engine.againstMarket`이 건너뜀, 추가 매수는 그대로, `auto.btcAlign`을 꺼도 작동. 백테스트 회의+추가 매수 손익비 0.96 → 1.02 · 진입 약 31% 줄어듦). `pro.on`은 예전처럼 '날씨별 배율' — 3.3.3부터 설정 메뉴에서 오토 모드 설정(`#auto`)과 프로 모드 설정(`#pro`)이 따로: 날씨별 배율은 프로 화면 `#wxlev` 카드에서 저장(`wxsave`, 고치는 중엔 `wxDirty`로 다시 그리기 멈춤), 오토 설정 저장은 `settings.pro`를 그대로 둠. 프로 화면 맨 위 '프로 모드란?' → `app.js proIntro`(프로 모드 한눈에: 일반 오토와 비교 창, 숫자는 이 앱 백테스트·지금 설정 그대로 — 남의 앱 숫자 베끼지 않음). 새 기능은 형이 켜고 끌 때만 매매가 바뀌게(기존 진입 크기·횟수 그대로). 백테스트(176일, 예전 회의 판정): 회의 기본 손익비 0.86 · 회의 추가 매수 포함 0.97 · 속도 조절 0.95 · 거미줄 0.86(평단 0.11% 유리) · 폭풍 줄임은 규칙 진입에서 차이 ±0.03.
- 분석 근거(3.3.0~): `analysis.evidence`(1H 박스·볼린저·EMA20/50/200·15분 모멘텀·거래량 20봉·24h 고저·15분봉 20선·20일선)를 회의 결과 `m.ev`에 같이 — 판정엔 안 씀(뉴스는 프로 `news`를 켰을 때만 `m.ev.news`·`m.ev.score.news`). 창 순서: 토론 결론(매수·매도 근거) → 차트 → 뉴스. 사무실 판정 아래 "분석 근거 보기"(`officeview.openEvidence`). 뉴스는 서버 `/bd/news?sym=`(`core.ts news`: 구글 뉴스 RSS 한국어, 코인별 10분 캐시, 실패하면 지난 캐시) → 이 길이 바뀌면 함수 다시 배포.
- 앱 동기화(`cloud.js`): 4초마다 `kv?select=key,rev,updated_at`만 받고 바뀐 칸만 내용까지(5분마다 한 번은 전부). 서버 밖에서 kv를 고칠 땐 rev나 updated_at을 꼭 바꿔야 기기가 알아챔.
- 앱 기록(`state.log`): info·signal은 같은 말(숫자만 다른 것 포함)이면 10분 안엔 한 번만(3.3.4~, 300줄이 1시간 만에 차던 문제). 시험에서 판정 말 개수로 진입을 세지 말고 진입 기록으로 셀 것.
- 회의 진입 설정(수동, 3.3.5~, 화면 `#manual` = `app.js RENDER.manual`, 설정 `settings.manual` = `strategy.MANUAL` 기본값): 사무실에서 직접 연 회의 판정으로 진입할 때(진입 버튼·판정 바로 진입·판정 추가 매수)만 — 오토 진입엔 안 씀. `pct`(0 = 매매 화면 %, 판정 바로 진입은 오토 1차 %) · `levMode` ui/weather/fixed(+`lev`, 실전은 30배까지) · `exit` plan(판정 손절·목표 거리)/roe(`tpPct`·`slPct` 증거금 대비) · `minConf`(0 = 제한 없음) · `maxAgeMin`(기본 30, 지나면 판정 박스 숨김). 도우미 `manualLev`·`manualPct`·`manualExits`·`manualAgeOk`·`manualConfOk`. 판정 바로 진입(`auto.follow`)은 오토 화면에서 이 화면으로 옮김(값 자리는 그대로 `auto.follow`). 기본값 = 예전 동작. **오토가 이어받기**(`manual.adopt`, 3.3.6~, 기본 끔): `engine.adopt`가 `step`에서 오토가 안 연 포지션을 만나면 그 코인의 가장 최근 꼬리표가 '직접 연 회의 진입'(`actions.openManual`이 `{ src: 'office', side, hand: 1 }`)이고 방향 같고 24시간 안·아직 안 이어받은 것(`run.adopted[sym]` = 꼬리표 시각)이면 `run.trades[sym] = { adopted: true, src: 'office', … }`(익절·손절 둘 다 있으면 그 가격 고정 = 회의 방식, 없으면 규칙 방식) → 이후 `followAdd`·`manage` 그대로. 이어받은 매매는 하루 횟수(`ownN`)·손실 브레이크·멀티 끔·시간 끝 계산에서 뺌.
- 오토 일시정지(3.6.0~, `run.hold`): 오토 카드 '⏸ 일시정지(새 진입만 멈춤)' — `engine.held()`면 `step`의 새 진입·`oneAtATime`이 건너뜀(추가 진입·익절·손절·거미줄은 그대로), 풀기 전까지 계속, 오토를 새로 켜면 풀림. 서버가 돌리는 오토(모의·실전 runner=server)는 앱이 `run` 통째가 아니라 act `runHold`(startedAt 같을 때 hold 칸만 바꿈 + 텔레그램)를 보냄 — 오래된 run으로 열린 포지션 기록을 덮지 않게. `live.ts` 저장 충돌 때도 hold는 최신 값 유지. 텔레그램 /status에 표시. 텔레그램 `/pause`(/일시정지)·`/resume`(/재개)로도 켬/끔(3.6.1~, `live.ts setHold` — kv run의 hold 칸만 바꿈 + 기록 한 줄, 서버 tick의 `tgCommands`에서 처리라 최대 1분 늦음). 서버 테스트 L19a~e(K5/K6 update_id는 30~32). 텔레그램 명령어 목록(`live.ts menuText`·`tgMenu`): /help 답장 = 전체 목록, `MENU_V`가 바뀔 때마다 모든 사람에게 한 번 먼저 보냄(`notify.sent`의 `menu|버전`) + 봇 메뉴(/ 버튼) `setMyCommands` 등록, 텔레그램 새로 연결할 때도. **명령어를 더하거나 바꾸면 `menuText`·`setMyCommands` 목록·`MENU_V`를 같이 고칠 것**(테스트 M1~M4).
- 지금 익절·손절 % 표시(3.6.3~): 포지션 카드 '익절/손절 다시 걸기' 라벨 `#tpnow`·`#slnow`에 '지금 N%', 버튼은 `app.js exitChips`(그 값·가장 가까운 값 버튼에 `data-now` = 노란 테두리만, 버튼 안 글자 없음 · 없으면 '없앰'에 테두리 · 3.6.4부터 `#poscard .chips`는 5칸 같은 크기 격자 — 형 요청) · 계산 `exitPct`(증거금 대비 = 가격 차 × 배율). 일시정지되면 맨 위 띠·오토 카드 문구가 '⏸ 오토 일시정지됨'(`#autobar.held`는 점 깜빡임 멈춤).
- 모든 포지션 한 번에 닫기(3.6.0~): 트레이딩 잔액 카드 버튼(`#closeall`) → 확인창(코인별 손익 · 오토 켜져 있으면 일시정지 안내) → `actions.closeManual` 100%를 코인마다(하나 실패해도 나머지 계속, 못 닫은 것 알림).
- 기록의 증거금(3.3.7~): `strategy.entryPlan`이 `margin`(목표 = 잔고 × %)과 `used`(실제 주문 수량 × 가격 ÷ 배율)를 같이 줌 → 진입·추가 진입 기록·주문 안내는 `used`(최소 단위로 내림해 목표보다 작을 수 있음). 거미줄은 `engine.webMargin`(지금 칸 · 다 채우면).
- 회의 진입 익절 거리(3.4.9~, `auto.officeRr`, 기본 2): 오토의 회의 진입(`openOffice0`·회의 추가 매수)은 `engine.planOf`가 판정 손절 거리 × officeRr로 익절을 다시 정함(2 = 판정 그대로). 수동 회의 진입은 안 바뀜. 백테스트(`office_bt.mjs 추가매수포함 추가+rr1 …`, 20배): 낮출수록 승률↑ 손익비↓ — 2배 32%·0.97 / 1.5배 40%·0.90 / 1배 51%·0.86. '본전 지키기'(be 변형)도 손익비 안 좋아짐.
- 오토 익절 기본값(3.6.2~): `auto.tpPct` 10 → **50**(증거금 대비 %, 평단 기준 · 20배면 가격 2.5%). 익절·손절 % 방식(`exit: 'roe'`)의 규칙 진입·추가 진입에만 씀 — 회의 진입은 판정 거리(`officeRr`), ATR 방식은 `tpAtr`. 형 설정도 같은 날 `exit` atr → roe · `tpPct` 50으로 바꿈(바꾸기 전 DB `backup_tp50` 표). 테스트가 기본 익절을 가정하면 `tpPct`를 직접 적을 것(bt_unit·full C10).
- 이미 지난 익절·손절(3.4.7~): 실전 바이비트는 10001로 거절 → 수동 버튼(`actions.setTpPct`·`setSlPrice`)은 쉬운 말로 막고 넘은 % 버튼은 흐리게, 오토(`engine.setExits`)는 모의처럼 시장가로 바로 닫음.
- 실전 배율: `engine.levFor`가 실전(모의 아닌 client)이면 `LIMITS.maxLev`(30)로 자름(3.3.4~) — 서버 `guardClient`가 바이비트 배율만 낮추면 수량은 큰 배율로 계산돼 증거금이 커지던 문제. 모의는 설정 그대로.
- 회의 진입 백테스트(3.6.5~, 백테스트 화면 '🏢 회의 진입 백테스트' = `app.js runOfficeBacktest`): `officebt.officeVerdicts`가 회의 주기(`officeEvery`: 회의만 = `tf`, 규칙+회의 = `officeTf`, 1분은 5분)마다 그때까지 닫힌 5분·15분·1시간봉 + OI·롱숏(1시간 기록, `bybit oiHistory`·`ratioHistory`) + 공포·탐욕(하루)으로 `analysis.meeting`을 다시 열고(뉴스 없음) → `backtest.simulate(..., { office: officeOpt(...) })`가 5분봉으로 오토 회의 진입 흉내(확신도 기준·연속 판정·BTC 흐름/뚜렷·판정 손절 거리×`officeRr`·회의 추가 매수(간격·75%·2번 연속·목표 60% 전)·물타기 없음). `officeVariants`(추가 매수 끔·75%↑·2번 연속·익절 1.5/3배·BTC 흐름) 비교, '이 회의 설정을 오토 모드에 쓰기'는 그 값만 바꿈. '🔍 회의 설정 72가지 찾기'(`btofind`) = `officeGrid`(확신 65/70/75 × 연속 1/2 × 익절 1.5/2/3 × 추가 끔/켬 × BTC 따라/안 봄)를 1분봉 확인 없이 빠르게 돌리고 `pickBest`(수익률 위 8 + 승률 1등)만 1분봉까지 다시 계산, 표에 🏆 수익률·🎯 승률 1등. 최대 6개월. 규칙+회의에서 회의 포지션에 규칙 추가 매수·하루 횟수·손실 브레이크·멀티 끔은 흉내 안 냄. 테스트 `obt_unit.mjs`·`obt_ui.py`.
- 진입 규칙 '추세 눌림 35'(3.6.6~, `auto.rule = 'trend35'`, 형이 고를 때만): `strategy.pullSignal(b5, b15, b60)` = `trendDir`(EMA20>50 & 3봉 전보다 오름) 1시간·15분 같은 방향 + 5분 RSI < `PULL.rsi`(35)(내림이면 > 65) → 추세 방향, 손절 15분 ATR×2 · 익절 손절 거리×2(고정, `t.pull` = 추가 매수·물타기 없음). `ruleTf`: 봉 설정과 상관없이 5분마다(`dueSources`·`step`). 엔진 `pullSig`(barsFn 15·60) → `an.pull` → `open0`이 고정 손절·익절. 규칙 백테스트(`runBacktest`)는 이 규칙이면 회의 진입 백테스트로 넘김. 회의 진입 백테스트 표 맨 아래 '📈 추세 눌림 35' 3줄(`officebt.pullRows`·`pullVerdicts`, 지금·1차 10% 10배·5% 20배) → 쓰기 = rule trend35 + source 'rule'. 백테스트(170일·5코인): 10%·10배 +23% 손익비 1.07 앞뒤 둘 다 + · 회의 판정은 어떤 거르기로도 옆걸음 손익비 0.7~0.86(`office_bt.mjs` C1~C9). 회의 거르기 `auto.officeTrend`(1시간·15분 추세 같은 방향만)·`auto.officeAgree`(보고서 N개↑, `strategy.officeAgree`) = `engine.officeGate`, 기본 끔. 회의 설정 찾기 72가지 = 확신 65/75 × 연속 1/2 × 익절 1.5/2/3 × 추가 끔/켬 × 거르기 없음/추세/추세+보고서3, `pickBest`는 손익비 순(거래 20번↑). 표에 손익비 칸. 테스트 `pull_unit.mjs`. 추세 눌림 켬/끔 3개(3.6.7~, 오토 설정 `#f-pwk`·`#f-plv`·`#f-pbe`, 기본 끔): `auto.pullWeekend`(UTC 토·일 새 진입 쉼, `strategy.isWeekend`) · `auto.pullLowVol`(15분 ATR < 가격의 `PULL.minAtrPct` 0.35%면 쉼) = `pullSignal(..., opt)` · `auto.pullBe`(본전 지키기: `engine.pullBreakeven`이 `manage`에서 진입 뒤 고·저가 1R(`t.slD`) 넘으면 손절 = `t.entry`×(1±0.0012), `t.be`, 한 번만 — 3.6.7 뒤 연 포지션만 `entry`·`slD`가 있음). 백테스트: `officeOpt(pull)`이 `weekend`·`minAtr`·`be`를 넘김, `pullRows` 5줄(쉬기 · 쉬기+본전 추가). 176일: 손익비 1.13 → 주말 1.27 → 주말+잔잔 1.38 · 본전 지키기는 승률↑(59%). 3.6.8~: 백테스트 줄 설정이 이미 오토 설정과 같으면 '쓰기' 대신 '✅ 지금 오토 모드에 쓰는 중'(`app.js variantInUse`). 3.6.9~: 오토가 추세 눌림으로 진입 중(`officebt.usesPull`)이면 '지금 설정' 줄 = `pull: true`(추세 눌림으로 흉내), 회의 줄·72가지는 '🏢 회의:' + `set.source = 'office'`(쓰면 진입 방식 회의로), 지금과 같은 추세 눌림 줄은 뺌.
- 백테스트 기간: 1개월(30일)~2년. `runBacktest`가 지표 준비용 약 260봉을 앞에 더 받고 `simulate(..., { from })`로 고른 기간만 매매.
- 바이비트 10006(요청 많음): 조회(GET)만 잠깐 쉬고 2번까지 다시.
- 한 isolate 안에서 tick·act·watch는 `serial()`로 하나씩(앱 모듈의 전역 상태 `S`를 같이 쓰기 때문).

## 배포 순서(앱을 바꿀 때마다)
- 형 지시(2026-12-06): 앱을 바꾸면 **묻지 말고 항상 바로 배포**(아래 순서 끝까지).
1. `js/app.js`의 `VERSION`과 `sw.js` 캐시 이름을 같이 올림(`grep -rl "x.y.z" js sw.js index.html | xargs sed -i 's/x.y.z/x.y.w/g'`).
2. 테스트 → 커밋.
3. 그 커밋 해시를 `server.json`에 적고 한 번 더 커밋 → push.
4. `curl -s https://ywpdwcnzkykbbqocgzew.supabase.co/functions/v1/bd/health`에 새 `commit`이 보일 때까지 확인(5분 안). `backup`에 `saved x.y.z`(또는 `exists`)가 보이면 서버 버전 백업도 끝.
5. 버전별 백업: GitHub Action이 `v<VERSION>` 태그·Release를 만들었는지 확인(`gh api repos/matkang/coindesk/git/refs/tags/vx.y.z`).

서버 코드(`server/*.ts`)를 바꿨을 땐 함수를 다시 배포해야 함:
- Supabase MCP가 있으면 `deploy_edge_function`(name `bd`, entrypoint `index.ts`, `verify_jwt` false, 세 파일 전부).
- 또는 CLI: `mkdir -p supabase/functions/bd && cp server/*.ts supabase/functions/bd/ && supabase functions deploy bd --project-ref ywpdwcnzkykbbqocgzew --no-verify-jwt` (끝나면 `supabase/` 폴더는 지움).
- 배포 전 `cd tests/server && deno run -A live_test.ts` 통과 확인.

## 클라우드 세션(Claude 앱의 Claude Code)에서 작업할 때
- 앱은 GitHub Pages가 **`main` 브랜치**를 그대로 내보냄 → 작업 브랜치(`claude/...`)에만 올리면 배포 안 됨. 형이 배포를 원하면 `main`에 합친 뒤 위 배포 순서(4번 `/bd/health` 확인까지)를 끝내야 함.
- 서버 함수 배포·SQL은 Supabase 커넥터(MCP)가 연결돼 있을 때만 가능. 없으면 형에게 claude.ai에서 Supabase 커넥터 연결을 부탁.
- 테스트용 브라우저: `pip install playwright && python3 -m playwright install --with-deps chromium`(시스템 크롬이 없으면 `mock.CHROME_PATH`가 None → Playwright 크로미움 사용). Deno는 `curl -fsSL https://deno.land/install.sh | sh` 또는 `npm i -g deno`.

## 테스트
- 준비: `pip install playwright && playwright install chromium` · Node 18+ · Deno.
- `cd tests && python3 full.py`(115개, 약 6분) — 앱 전반. 바꾼 곳에 맞는 파일도 같이: `auto.py`·`auto_both.py`(오토), `live_auto.py`(실전 오토), `office_gate.py`(회의 진입 기준·손실 브레이크·알림·풀기), `lock_ui.py`(오토 탭 잠금·다시 켜기), `endless_ui.py`(실행 시간 0 = 끄기 전까지 계속), `dupwarn_ui.py`(로그인 안 한 기기 실전 오토 겹침 경고), `srv_ui.py`(서버 실전 카드), `tg_ui.py`(텔레그램), `vault_ui.py`(키 동기화), `swipe_ui.py`(밀어서 화면 넘기기), `fit_test.py`(글자 맞춤), `sfx_test.py`(효과음), `sync_diet.py`(바뀐 칸만 받기), `login_ui.py`(첫 화면·Google 로그인·가이드·계정 삭제·자리), `upd.py`(새 버전 자동 바꿈 — `/tmp/upd`에 앱 복사 후), `manual_ui.py`(회의 진입 설정(수동): 저장·최소 확신도·유효 시간·직접 배율·익절/손절 %·판정 바로 진입 옮김), `hold_ui.py`(오토 일시정지: 추가 진입·익절은 되고 새 진입은 안 됨·풀기·다시 켜면 풀림), `closeall_ui.py`(모든 포지션 한 번에 닫기), `pctmark_ui.py`(익절·손절 다시 걸기 버튼의 '지금 %' 표시 · 일시정지됨 문구), `obt_ui.py`(회의 진입 백테스트), `pro_ui.py`(프로 화면 켬/끔·날씨별 배율 저장·오토 설정과 나눔·레이더·거미줄 진입·폭풍 줄임·멀티 끔·뉴스 반영·BTC 뚜렷·분석 근거 창).
- 단위: `node add_unit.mjs`, `node unit.mjs`, `node pro_unit.mjs`(폭풍 줄임·거미줄 계산·설정 옮기기·분석 근거·뉴스 점수), `node strict_unit.mjs`(BTC 뚜렷할 때만), `node adopt_unit.mjs`(오토가 이어받기), `node obt_unit.mjs`(회의 진입 백테스트 계산), `node pull_unit.mjs`(추세 눌림 35·회의 거르기 엔진).
- 회의 백테스트: `node office_bt_fetch.mjs`(바이비트 과거 봉 → `tests/bt_data/`, 바이비트가 막힌 곳에선 못 받음) → `node office_bt.mjs [변형...]`(구간별 승률·손익비 비교). 회의 판정을 바꿀 땐 이걸로 예전과 비교(`LEV=30`·`LAST=30`·`BYSYM=1`·`BTCSPLIT=1` = BTC 흐름 같음·애매·반대로 나눔). 'BTC 흐름과 같은 방향만' 켬/끔: 회의는 `node office_bt.mjs base BTC끔 추가매수포함 추가매수+BTC끔`, 규칙 진입은 `node btc_align_bt.mjs`(앱 `backtest.simulate`, 형 오토 설정). 서버: `cd server && deno run -A live_test.ts`.
- 각 테스트는 끝에 `총 N개 중 통과 M개`를 찍음. 새 기능엔 테스트를 같이 추가.

## 지켜온 원칙
- 포지션·오토 상태는 업데이트해도 유지돼야 함(설정 새 항목은 `strategy.merge`로 기본값 채움).
- 실전 바이비트 `createdTime`은 예전 값일 수 있음 → 진입 시각·종료 기록 매칭은 서버/기기가 처음 본 때(`seenAt`)·크기 바뀐 때(`szAt`) 기준.
- 실전 텔레그램 알림은 서버가 실전 키를 맡고 있으면 **서버 감시만** 보냄(기기 relay 무시).
- 실전 누적 수익률 = 누적 손익 ÷ 넣은 증거금 합계(잔고로 거꾸로 계산하지 않음).
- 여러 사람이 씀(Google 로그인, 자리 20명). 서버 모듈 상태 `S`는 사용자마다 `prime()`으로 새로 채움 — 사용자끼리 섞이지 않게.
- `index.html` CSP가 `style-src 'self'`라서 HTML 글자 속 `style="…"`는 무시됨 → 길이·위치는 JS로(`el.style.setProperty`, `data-*`).
- 자리 확인이 실패해도 실전 감시·매매는 멈추면 안 됨(`seats()`는 마지막 목록 / 모두 허용으로).
