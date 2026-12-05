# 첫 화면 · Google 로그인(PKCE) · 자리 꽉 참 · 계정 삭제 · 가이드 · 알림 터치로 닫기 — 가짜 Supabase
import json, time, base64, hashlib, re
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
from mock import Mock, serve
PORT = 8181; URL = f'http://127.0.0.1:{PORT}/'
srv = serve(PORT); res = []
BASE = 'https://ywpdwcnzkykbbqocgzew.supabase.co'
def check(n, ok, d=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (f'  — {d}' if d else ''), flush=True)
def txt(pg, sel):
    try: return pg.inner_text(sel, timeout=2000) if pg.query_selector(sel) and pg.is_visible(sel) else ''
    except Exception: return ''
def confirm(pg): pg.click('#sheet [data-r="1"]'); pg.wait_for_timeout(500)
now = int(time.time() * 1000)
# 가짜 서버 상태
srvst = {'kv': [], 'ops': [], 'full': False, 'authorize': None, 'token': None, 'cancel': False, 'down': False}
def jwt(sub):
    seg = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
    return f"{seg({'alg': 'none'})}.{seg({'sub': sub, 'exp': now // 1000 + 3600})}.x"
def handle(route):
    req = route.request; u = req.url
    def ok(v, st=200): route.fulfill(status=st, content_type='application/json', body=json.dumps(v), headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
    if req.method == 'OPTIONS': return ok({})
    if '/auth/v1/authorize' in u:
        srvst['authorize'] = u
        q = parse_qs(urlparse(u).query)
        back = q['redirect_to'][0] + ('?error=access_denied&error_description=cancelled' if srvst['cancel'] else '?code=fake-auth-code')
        return route.fulfill(status=302, headers={'location': back})
    if '/auth/v1/token' in u:
        srvst['token'] = (u, json.loads(req.post_data or '{}'))
        return ok({'access_token': jwt('g-user'), 'refresh_token': 'r1', 'expires_in': 3600, 'user': {'id': 'g-user', 'email': 'newbie@gmail.com', 'app_metadata': {'provider': 'google'}}})
    if '/rest/v1/kv' in u: return ok(srvst['kv'])
    if '/rest/v1/trades' in u: return ok([])
    if '/rest/v1/rpc/trade_stats' in u: return ok([])
    if '/functions/v1/bd/act' in u:
        o = json.loads(req.post_data or '{}').get('ops', []); srvst['ops'].extend(o)
        if any(x['op'] == 'deleteMe' for x in o): return ok({'ok': True, 'deleted': True})
        if srvst['down']: return ok({'error': '서버 오류 502'}, 502)
        if srvst['full']: return ok({'error': '지금은 24시간 서버 자리가 다 찼어요(최대 20명) — 로그인 없이 이 기기에서 계속 쓸 수 있어요', 'code': 'full'}, 403)
        for x in o:
            if x['op'] == 'import':
                srvst['kv'] = [{'key': k, 'value': v, 'rev': 1} for k, v in x['data'].items() if v is not None]
        out = {'ok': True, 'results': [], 'kv': {r['key']: {'value': r['value'], 'rev': r['rev']} for r in srvst['kv']}}
        if any(x['op'] == 'tgStatus' for x in o): out['tg'] = {'on': False}
        return ok(out)
    return ok({})

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    def page(init="localStorage.setItem('ibClosed','true');localStorage.setItem('testNoAlert','1');"):
        m = Mock(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, service_workers='block')
        ctx.add_init_script(init); m.attach(ctx); ctx.route(BASE + '/**', handle)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        return ctx, pg, errs

    # ① 처음 연 사람: 첫 화면
    ctx, pg, errs = page()
    pg.goto(URL); pg.wait_for_timeout(2500)
    w = txt(pg, '#welcome')
    check('W1 처음 열면 첫 화면(Google로 시작 · 로그인 없이 · 예전 이메일)', 'Google로 시작하기' in w and '로그인 없이' in w and '이메일' in w, w[:80])
    pg.click('[data-w=local]'); pg.wait_for_timeout(400)
    check('W2 동의 안 하면 못 넘어감(알림이 첫 화면 위에 보임)', pg.is_visible('#welcome') and '체크' in txt(pg, '#toast'), txt(pg, '#toast'))
    pg.click('#toast'); pg.wait_for_timeout(250)
    check('W3 알림을 한 번 누르면 바로 닫힘', not pg.is_visible('#toast'))
    pg.check('#w-agree'); pg.click('[data-w=local]'); pg.wait_for_timeout(600)
    check('W4 동의 → 로그인 없이: 첫 화면 닫히고 사무실 안내(가이드) 보임', not pg.query_selector('#welcome') and pg.is_visible('.gmodal'), '')
    pg.reload(); pg.wait_for_timeout(2000)
    check('W5 다시 열면 첫 화면 안 나옴', not pg.query_selector('#welcome'))
    pg.screenshot(path='/tmp/claude-0/s/769010561403/scratchpad/w_office.png')
    check('W6 오류 없음(로그인 없이)', not errs, str(errs[:3]))
    ctx.close()

    # ② Google로 시작 → Google(가짜) → 돌아옴 → 로그인 + 이 기기 데이터 올림
    ctx, pg, errs = page()
    pg.goto(URL); pg.wait_for_timeout(2000)
    pg.screenshot(path='/tmp/claude-0/s/769010561403/scratchpad/w_welcome.png')
    pg.check('#w-agree'); pg.click('[data-w=google]'); pg.wait_for_timeout(4500)
    au = srvst['authorize'] or ''
    q = parse_qs(urlparse(au).query)
    check('W7 Google 로그인 주소(provider=google · PKCE s256 · 돌아올 주소 = 앱)', q.get('provider') == ['google'] and q.get('code_challenge_method') == ['s256'] and q.get('redirect_to') == [URL] and len(q.get('code_challenge', [''])[0]) >= 43, au[:160])
    tu, tb = srvst['token'] or ('', {})
    ch = base64.urlsafe_b64encode(hashlib.sha256(tb.get('code_verifier', '').encode()).digest()).decode().rstrip('=')
    check('W8 돌아온 code를 이 기기 비밀값(verifier)으로 바꿈', 'grant_type=pkce' in tu and tb.get('auth_code') == 'fake-auth-code' and ch == q.get('code_challenge', [''])[0], json.dumps(tb)[:120])
    check('W9 주소창에서 code 지움', 'code=' not in pg.url, pg.url)
    sess = pg.evaluate("JSON.parse(localStorage.getItem('cloudSess'))") or {}
    check('W10 로그인됨(Google · 이메일)', sess.get('via') == 'google' and sess.get('email') == 'newbie@gmail.com', json.dumps(sess)[:120])
    check('W11 처음이라 이 기기 데이터를 서버로 올림(import)', any(o['op'] == 'import' and o['data'].get('paper') for o in srvst['ops']))
    check('W12 로그인 알림 + ☁ 표시', 'newbie@gmail.com' in txt(pg, '#toast') and '☁' in txt(pg, '#strip'), txt(pg, '#toast') + ' | ' + txt(pg, '#strip'))
    # 24시간 서버 화면: Google 표시 · 계정 삭제
    pg.goto(URL + '#cloud'); pg.wait_for_timeout(800)
    c = txt(pg, '#cloud-body')
    check('W13 서버 화면: Google 계정 · 계정 삭제 버튼', 'Google' in c and '계정 삭제' in c and '형' not in c, c[:80])
    # 키 화면: Google은 잠금 비밀번호를 직접 정함
    pg.goto(URL + '#keys'); pg.wait_for_timeout(600)
    k = txt(pg, '#keys-body')
    check('W14 Google 계정은 "키 잠금 비밀번호"(서버 로그인 비밀번호 아님)', '키 잠금 비밀번호' in k and '서버 로그인 비밀번호' not in k, '')
    pg.fill('#ak', 'A' * 18); pg.fill('#as', 'B' * 36); pg.fill('#ap', 'lockpass1'); pg.fill('#ap2', 'lockpass2')
    pg.click('[data-act=connect]'); pg.wait_for_timeout(500)
    check('W14b 잠금 비밀번호 두 칸이 다르면 막음(오타 방지)', pg.is_visible('#ap2') and '서로 달라요' in txt(pg, '#toast'), txt(pg, '#toast'))
    pg.click('#toast')
    pg.click('[data-guide=api]'); pg.wait_for_timeout(500)
    g = txt(pg, '#guide-body')
    check('W15 키 화면 → 가이드 API 탭(단계·권한 체크)', '바이비트 API 키 만들기' in g and '출금 권한' in g and 'IP 제한 없음' in g, g[:60])
    pg.screenshot(path='/tmp/claude-0/s/769010561403/scratchpad/g_api.png', full_page=True)
    names = pg.eval_on_selector_all('[data-gtab]', 'els=>els.map(e=>e.dataset.gtab)')
    okt = []
    for n in names:
        pg.click(f'[data-gtab={n}]'); pg.wait_for_timeout(150)
        okt.append(len(txt(pg, '.gd-body')) > 200 and pg.get_attribute('.gd-body', 'data-tab') == n)
    check('W16 가이드 탭 7개 모두 열림', len(names) == 7 and all(okt), str(names))
    pg.click('[data-gtab=faq]'); pg.click('.gd-qa summary'); pg.wait_for_timeout(200)
    check('W17 자주 묻는 질문 펼치기', pg.is_visible('.gd-qa[open] p'))
    pg.goto(URL + '#settings'); pg.wait_for_timeout(500)
    st = txt(pg, '#settings-body')
    check('W18 설정: 📘 가이드 있음 · 예전 깃허브 연동은 숨김', '📘 가이드' in st and '기기 연동' not in st, '')
    check('W18b 설정에 개인정보·이용 안내 링크', pg.locator('#settings-body a[href="privacy.html"]').count() == 1)
    pp = ctx.new_page(); pp.goto(URL + 'privacy.html'); pp.wait_for_timeout(500)
    pt = pp.inner_text('main')
    check('W18c 개인정보·이용 안내 페이지(받는 정보·삭제·위험 안내)', '이메일 주소' in pt and '계정 삭제' in pt and '투자 조언이 아니에요' in pt and '서버 관리자도' in pt, pt[:60])
    pp.close()
    # 서버에 맡긴 키 만료가 가까우면 키 화면에 경고(서버가 본 만료일)
    srvst['kv'] = [r for r in srvst['kv'] if r['key'] not in ('keyvault', 'livesrv', 'keyinfo')] + [
        {'key': 'keyvault', 'value': {'hint': 'ABCD••••567', 'at': now, 'v': 1}, 'rev': 1},
        {'key': 'livesrv', 'value': {'on': True, 'hint': 'ABCD••••567', 'at': now}, 'rev': 1},
        {'key': 'keyinfo', 'value': {'expires': now + 3 * 86400e3 - 60e3, 'chk': now}, 'rev': 1}]
    pg.reload(); pg.wait_for_timeout(1500); pg.goto(URL + '#keys'); pg.wait_for_timeout(800)
    sc = txt(pg, '#srvcard')
    check('W18d 서버 키 만료 7일 안 → 키 화면에 남은 날 경고', '키 만료' in sc and '3일 남음' in sc and pg.locator('#srvcard .warn').count() >= 1, sc[:120])
    # 계정 삭제
    pg.goto(URL + '#cloud'); pg.wait_for_timeout(600)
    pg.click('[data-act=cldelete]'); pg.wait_for_timeout(300); confirm(pg); confirm(pg); pg.wait_for_timeout(2500)
    sess2 = pg.evaluate("localStorage.getItem('cloudSess')")
    check('W19 계정 삭제 → 서버에 deleteMe(확인 값) → 로그아웃', any(o['op'] == 'deleteMe' and o.get('confirm') == 'DELETE' for o in srvst['ops']) and sess2 in (None, 'null'), str(sess2)[:60])
    check('W20 오류 없음(Google 로그인)', not errs, str(errs[:3]))
    ctx.close()

    # ③ Google에서 취소하고 돌아옴
    srvst.update(cancel=True, token=None, ops=[], kv=[])
    ctx, pg, errs = page("localStorage.setItem('ibClosed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('agreed','true');")
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.click('[data-w=google]'); pg.wait_for_timeout(3500)
    check('W21 취소하고 돌아옴 → 안내 · 로그인 안 됨 · 주소 정리', '취소' in txt(pg, '#toast') and srvst['token'] is None and 'error=' not in pg.url, txt(pg, '#toast') + ' ' + pg.url)
    ctx.close()

    # ④ 자리가 다 참 → 로그아웃하고 이 기기에서 계속
    srvst.update(cancel=False, full=True, token=None, ops=[], kv=[])
    ctx, pg, errs = page("localStorage.setItem('ibClosed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('agreed','true');")
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.click('[data-w=google]'); pg.wait_for_timeout(4500)
    sess = pg.evaluate("localStorage.getItem('cloudSess')")
    check('W22 자리 꽉 참 → 안내 + 로그아웃 + 이 기기에서 계속', '자리가 다 찼어요' in txt(pg, '#toast') and sess in (None, 'null') and '☁' not in txt(pg, '#strip'), txt(pg, '#toast'))
    check('W23 오류 없음(취소·꽉 참)', not errs, str(errs[:3]))
    ctx.close()

    # ④-2 처음 올리기가 서버 오류로 실패 → 로그인은 남고, 다음에 열 때 다시 올림
    srvst.update(full=False, down=True, token=None, ops=[], kv=[])
    ctx, pg, errs = page("localStorage.setItem('ibClosed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('agreed','true');")
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.click('[data-w=google]'); pg.wait_for_timeout(4500)
    t1 = txt(pg, '#toast'); pend = pg.evaluate("localStorage.getItem('cloudFirst')")
    srvst['down'] = False
    pg.reload(); pg.wait_for_timeout(3500)
    check('W23b 처음 올리기 실패 → 안내 · 다음에 열 때 다시 올림', '서버 연결 실패' in t1 and pend == 'true' and any(o['op'] == 'import' for o in srvst['ops'] if 'data' in o) and len(srvst['kv']) > 0 and pg.evaluate("localStorage.getItem('cloudFirst')") == 'false', f'{t1} | {pend} | kv {len(srvst["kv"])}')
    ctx.close()

    # ⑤ 서버 화면(로그인 전): Google 버튼 + 예전 이메일은 접혀 있음
    srvst.update(full=False, authorize=None)
    ctx, pg, errs = page("localStorage.setItem('ibClosed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('welcomed','true');localStorage.setItem('guideSeen','1');")
    pg.goto(URL + '#cloud'); pg.wait_for_timeout(1500)
    check('W24 서버 화면: Google로 로그인 · 이메일 칸은 접힘', pg.is_visible('[data-act=clgoogle]') and not pg.is_visible('#cl-email'))
    pg.click('[data-act=clgoogle]'); pg.wait_for_timeout(300)
    check('W25 동의 안 하면 Google로 안 감', srvst['authorize'] is None and 'cloud' in pg.url and '체크' in txt(pg, '#toast'), pg.url)
    pg.screenshot(path='/tmp/claude-0/s/769010561403/scratchpad/w_cloud.png')
    ctx.close()
    b.close()
srv.shutdown()
print(f'\n총 {len(res)}개 중 통과 {sum(res)}개')
