# 프로 모드(3.3.0) 점검 — 프로 화면 켬/끔·변동성 레이더 · 거미줄 진입 · 폭풍 비중 줄임 · 멀티 포지션 끔 · 분석 근거 창(뉴스)
import json
from playwright.sync_api import sync_playwright
from mock import Mock, serve

PORT = 8151
URL = f'http://127.0.0.1:{PORT}/'
srv = serve(PORT)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  — {detail}' if detail else ''), flush=True)

IDB = "k => new Promise(r=>{const q=indexedDB.open('bytedesk');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get(k);g.onsuccess=()=>r(g.result===undefined?null:g.result)}})"
PUT = "([k,v]) => new Promise(r=>{const q=indexedDB.open('bytedesk',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=()=>r(true)}})"
def idb(pg, k): return pg.evaluate(IDB, k)
def put(pg, k, v): pg.evaluate(PUT, [k, v])
def logs(pg): return [l['text'] for l in (idb(pg, 'logs') or [])]
def ppos(pg, sym='BTCUSDT'): return (idb(pg, 'paper') or {'pos': {}})['pos'].get(sym)
def confirm(pg): pg.click('#sheet [data-r="1"]'); pg.wait_for_timeout(600)
def txt(pg, sel): return pg.inner_text(sel) if pg.query_selector(sel) else ''
def location_hash(pg): return pg.evaluate('() => location.hash')
H = {'access-control-allow-origin': '*', 'content-type': 'application/json'}
NEWS = {'ok': True, 'items': [
    {'title': '비트코인, 9만 달러 다시 넘봐', 'src': '코인데스크', 'link': 'https://example.com/a', 'at': 0},
    {'title': '<b>나쁜</b> 링크 뉴스', 'src': '어딘가', 'link': 'javascript:alert(1)', 'at': 0},
]}

def bearish(m):
    orig = m.handle
    def h(route):
        u = route.request.url
        if '/v5/market/account-ratio' in u: return route.fulfill(status=200, headers=H, body=json.dumps(m.ok({'list': [{'buyRatio': '0.72', 'sellRatio': '0.28', 'timestamp': '1'}]})))
        if '/v5/market/open-interest' in u: return route.fulfill(status=200, headers=H, body=json.dumps(m.ok({'list': [{'openInterest': str(60000 - i * 300), 'timestamp': str(i)} for i in range(25)]})))
        return orig(route)
    m.handle = h

def setup(b, settings=None, bear=False, news_items=None):
    m = Mock()
    if bear: bearish(m)
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script("localStorage.setItem('guideSeen','1');localStorage.setItem('welcomed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('ibClosed','true');")
    m.attach(ctx)
    m.news_hits = 0
    def news(route):
        m.news_hits += 1
        it = [{**x, 'at': int(__import__('time').time() * 1000) - 3600e3} for x in (news_items or NEWS['items'])]
        route.fulfill(status=200, headers=H, body=json.dumps({'ok': True, 'items': it}))
    ctx.route('**/functions/v1/bd/news**', news)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install()
    pg.goto(URL); pg.wait_for_timeout(1500)
    if settings is not None:
        a = {**{'source': 'rule', 'follow': 'off', 'symbols': ['BTCUSDT'], 'maxSymbols': 3, 'lev': 20, 'firstPct': 10, 'tpPct': 10, 'maxTrades': 20, 'hours': 12, 'skipWeak': False, 'btcAlign': False, 'autoSl': True, 'slAfterStage': 4, 'slDistPct': 90, 'rsiLow': 30, 'rsiHigh': 70, 'maxMovePct': 1,
                  'dca': [{'stage': 2, 'lossPct': 25, 'cond': 'rsi', 'forcePct': 40, 'sizePct': 15}, {'stage': 3, 'lossPct': 40, 'cond': 'bb', 'forcePct': 60, 'sizePct': 33}, {'stage': 4, 'lossPct': 60, 'cond': 'bb', 'forcePct': 80, 'sizePct': 50}]},
             **settings.get('auto', {})}
        put(pg, 'settings', {'auto': a, 'pro': {**{'on': False, 'levByWeather': {'clear': 25, 'cloudy': 20, 'storm': 10}, 'stormFirstCut': 30, 'v': 3}, **settings.get('pro', {})}})
        pg.reload(); pg.wait_for_timeout(1500)
    return m, ctx, pg, errs

def ff(pg, sec):
    pg.clock.run_for(int(sec * 1000)); pg.wait_for_timeout(400)

def signal_bar(m, sym='BTCUSDT'):
    sc = 1 if sym == 'BTCUSDT' else 0.05
    last = m.bars[-1][4] * sc; c = last + 4200 * sc
    m.price(sym, c); m.bar(sym, last, c, h=c + 10 * sc, l=last - 10 * sc)
    return c

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])

    # ── 1. 프로 화면: 켬/끔·레이더·순위·날씨 ──
    m, ctx, pg, errs = setup(b)
    pg.goto(URL + '#settings'); pg.wait_for_timeout(800)
    check('R1 설정 메뉴에 프로 모드 칸', pg.query_selector('#settings-body [data-go="pro"]') is not None)
    pg.click('#settings-body [data-go="pro"]'); pg.wait_for_timeout(800)
    body = txt(pg, '#pro-body')
    check('R2 거미줄로 본 이득 — 처음엔 기록 없음', '거미줄로 본 이득' in body and '아직 기록이 없어요' in body, body[:120])
    check('R3 기본: 멀티만 켜짐(1/6) · 기능 카드 6개(뉴스 반영·BTC 뚜렷은 꺼짐)', txt(pg, '#pro-n') == '1/6' and len(pg.query_selector_all('.pro-f')) == 6 and pg.query_selector('[data-pro="news"].on') is None and pg.query_selector('[data-pro="btcStrict"].on') is None and pg.query_selector('[data-pro="multi"].on') is not None, txt(pg, '#pro-n'))
    check('R4 백테스트 숫자를 그대로 보여줌(거미줄 0.86→0.86 · 속도 0.97→0.95 · 폭풍은 규칙 진입만)', '0.86 → 0.86' in body and '0.97 → 0.95' in body and '규칙+회의 모드의 회의 판정 진입은 그대로' in body)
    check('R5 거미줄 설명: 10칸 · 5분 지나면 평단에 유리할 때만', '10칸' in body and '5분이 지나면 지금 값이 평단보다 유리할 때만' in body)
    check('R6 변동성 레이더: 게이지 5개(BTC 크게) · 바늘 설명', len(pg.query_selector_all('#radar svg.gauge')) == 5 and pg.query_selector('#radar svg.gauge.big') is not None and '바늘은 지금 시세 흔들림이에요' in body)
    g = pg.query_selector('#radar svg.gauge.big')
    pct = g.get_attribute('data-pct') if g else ''
    check('R7 BTC 바늘 값(0~1) · 날씨 버튼 하나만 불 들어옴', pct != '' and 0 <= float(pct) <= 1 and len(pg.query_selector_all('.tier-btns span.on')) == 1, pct)
    check('R8 흔들림 순위 5줄(날씨 칩·칸 3개)', len(pg.query_selector_all('.rank-row')) == 5 and len(pg.query_selector_all('.rank-row .meter3 i')) == 15)
    check('R9 날씨 보는 법(맑음·흐림·폭풍)', '맑음' in txt(pg, '.wx-legend') and '폭풍' in txt(pg, '.wx-legend') and '1차 비중 그대로' in txt(pg, '.wx-legend'))
    pg.click('[data-pro="stormOn"]'); pg.wait_for_timeout(600)
    s = idb(pg, 'settings')
    check('R10 폭풍 비중 줄임 켜기 → 저장 · 2/6 · 날씨 설명 바뀜', s['pro']['stormOn'] is True and txt(pg, '#pro-n') == '2/6' and '프로 1차 비중 30% 줄임' in txt(pg, '.wx-legend'), json.dumps(s['pro'])[:160])
    pg.click('[data-cut="50"]'); pg.wait_for_timeout(600)
    check('R11 줄이는 비율 50%로', idb(pg, 'settings')['pro']['stormFirstCut'] == 50 and '50% 줄임' in txt(pg, '.wx-legend'))
    pg.click('[data-pro="addSpeed"]'); pg.wait_for_timeout(300)
    sh = txt(pg, '#sheet')
    pg.click('#sheet [data-r="0"]'); pg.wait_for_timeout(400)
    check('R12 속도 조절 켤 때 "조금 나빠졌어요" 확인창 · 취소하면 그대로', '조금 나빠졌어요' in sh and idb(pg, 'settings')['pro']['addSpeed'] is False, sh[:120])
    pg.click('[data-pro="web"]'); pg.wait_for_timeout(500)
    check('R13 거미줄은 확인창 없이 바로 켜짐', idb(pg, 'settings')['pro']['web'] is True and pg.query_selector('[data-pro="web"].on') is not None and pg.query_selector('#sheet:not([hidden])') is None)
    pg.click('[data-pro="multi"]'); pg.wait_for_timeout(500)
    check('R14 멀티 끄기(확인창 없이)', idb(pg, 'settings')['pro']['multi'] is False and pg.query_selector('#sheet:not([hidden])') is None)
    # 오토 설정 화면에서 저장해도 프로 화면의 켬/끔은 그대로
    pg.goto(URL + '#auto'); pg.wait_for_timeout(800)
    pg.click('#auto-body [data-act="save"]'); pg.wait_for_timeout(800)
    p = idb(pg, 'settings')['pro']
    check('R15 오토 설정 저장해도 거미줄·폭풍·멀티 켬/끔 유지', p['web'] is True and p['stormOn'] is True and p['multi'] is False and p['stormFirstCut'] == 50, json.dumps(p)[:200])
    pg.reload(); pg.wait_for_timeout(1500); pg.goto(URL + '#pro'); pg.wait_for_timeout(800)
    check('R16 다시 열어도 그대로(폭풍·거미줄 켬, 멀티 끔 → 2/6)', txt(pg, '#pro-n') == '2/6' and pg.query_selector('[data-pro="web"].on') and pg.query_selector('[data-pro="stormOn"].on') and not pg.query_selector('[data-pro="multi"].on'), txt(pg, '#pro-n'))
    # 프로 모드 한눈에(일반 오토와 비교 창)
    pg.click('[data-act="prowhat"]'); pg.wait_for_timeout(200)
    ff(pg, 2)
    pm = txt(pg, '#pro-intro')
    nums = pg.eval_on_selector_all('#pro-intro .pm-num', 'els => els.map(e => e.textContent)')
    check('R18 "프로 모드란?" → 한눈에 비교 창(제목·일반 오토와 비교)', pg.query_selector('#pro-intro:not([hidden])') is not None and '프로 모드 한눈에' in pm and '일반 오토 모드와 비교' in pm, pm[:80])
    check('R19 숫자는 지금 설정 그대로(속도 2배 · 폭풍 50%↓ · 거미줄 10칸) · 일반/프로 막대', nums == ['2배', '50%↓', '10칸'] and len(pg.query_selector_all('#pro-intro .pm-bar')) == 13, str(nums))
    check('R20 백테스트 숫자 정직하게(0.97 → 0.95 조금 손해 · ±0.03 · 평단 0.11%)', '0.97 → 0.95' in pm and '±0.03' in pm and '0.11%' in pm)
    st = pg.eval_on_selector_all('#pro-intro .pm-st', 'els => els.map(e => e.textContent)')
    check('R21 기능마다 켬/끔 표시(속도 끔 · 폭풍 켬 · 거미줄 켬 · 뉴스 끔 · BTC 뚜렷 끔) · 뉴스 반영 최대 ±0.8 · 날씨: 폭풍만 1차 50% 줄임', st == ['끔', '켬', '켬', '끔', '끔'] and '1.02' in txt(pg, '#pro-intro [data-pf="btcStrict"]') and '±0.8' in txt(pg, '#pro-intro [data-pf="news"]') and '백테스트로 확인 못 해서' in pm and '1차 50% 줄임' in txt(pg, '#pro-intro .pm-tiles .storm') and txt(pg, '#pro-intro .pm-tiles').count('평소대로') == 2, str(st))
    pg.click('#pro-intro [data-pm="replay"]'); pg.wait_for_timeout(50)
    w0 = pg.evaluate("() => parseFloat(getComputedStyle(document.querySelector('#pro-intro .pm-box.gold .pm-bar.pro u')).width)")
    ff(pg, 2); pg.wait_for_timeout(1000)
    w1 = pg.evaluate("() => parseFloat(getComputedStyle(document.querySelector('#pro-intro .pm-box.gold .pm-bar.pro u')).width)")
    n1 = pg.eval_on_selector_all('#pro-intro .pm-num', 'els => els.map(e => e.textContent)')
    check('R22 다시 보기 → 막대가 처음부터 다시 차고 숫자도 끝까지', w0 < w1 and n1 == ['2배', '50%↓', '10칸'], f'{w0} → {w1} {n1}')
    pg.click('#pro-intro [data-pm="toggles"]'); pg.wait_for_timeout(800)
    check('R23 기능마다 켜고 끄기 → 창 닫히고 켬/끔 카드로', pg.query_selector('#pro-intro:not([hidden])') is None and location_hash(pg) == '#pro')
    pg.click('[data-act="prowhat"]'); pg.wait_for_timeout(300)
    pg.click('#pro-intro [data-pm="close"]'); pg.wait_for_timeout(300)
    check('R24 닫기', pg.query_selector('#pro-intro:not([hidden])') is None)
    # 뉴스 반영 켜기: 확인창(백테스트로 확인 못 함) → 취소면 그대로, 켜기면 저장
    pg.click('[data-pro="news"]'); pg.wait_for_timeout(300)
    sh = txt(pg, '#sheet')
    pg.click('#sheet [data-r="0"]'); pg.wait_for_timeout(400)
    check('N1 뉴스 반영 켤 때 확인창(최대 ±0.8 · 백테스트로 확인 못 한) · 취소하면 그대로', '±0.8' in sh and '백테스트로 확인 못 한' in sh and not idb(pg, 'settings')['pro'].get('news'), sh[:160])
    pg.click('[data-pro="news"]'); pg.wait_for_timeout(300); confirm(pg)
    check('N2 켜기 → 저장 · 3/6 · 뉴스 칩 켜짐', idb(pg, 'settings')['pro']['news'] is True and txt(pg, '#pro-n') == '3/6' and pg.query_selector('[data-pro="news"].on') is not None and '뉴스' in pg.eval_on_selector_all('.pro-chips span.on', 'els => els.map(e => e.textContent)'), txt(pg, '#pro-n'))
    # BTC 뚜렷할 때만: 확인창(진입 약 31% 줄어요) → 취소면 그대로, 켜기면 저장 · 다시 끄기
    pg.click('[data-pro="btcStrict"]'); pg.wait_for_timeout(300)
    sh = txt(pg, '#sheet')
    pg.click('#sheet [data-r="0"]'); pg.wait_for_timeout(400)
    check('B1 BTC 뚜렷할 때만 켤 때 확인창(0.96 → 1.02 · 진입 약 31% 줄어요) · 취소하면 그대로', '1.02' in sh and '31%' in sh and not idb(pg, 'settings')['pro'].get('btcStrict'), sh[:160])
    pg.click('[data-pro="btcStrict"]'); pg.wait_for_timeout(300); confirm(pg)
    check('B2 켜기 → 저장 · 4/6 · BTC 뚜렷 칩 켜짐', idb(pg, 'settings')['pro']['btcStrict'] is True and txt(pg, '#pro-n') == '4/6' and 'BTC 뚜렷' in pg.eval_on_selector_all('.pro-chips span.on', 'els => els.map(e => e.textContent)'), txt(pg, '#pro-n'))
    pg.click('[data-pro="btcStrict"]'); pg.wait_for_timeout(500)
    check('B3 끄기는 확인 없이 바로 → 저장 · 3/6', idb(pg, 'settings')['pro']['btcStrict'] is False and txt(pg, '#pro-n') == '3/6', txt(pg, '#pro-n'))
    # 오토 설정과 프로 설정 나눔: 설정 메뉴에 따로 · 오토 설정엔 날씨별 배율 칸 없음 · 프로 화면에서 날씨별 배율 저장
    pg.goto(URL + '#settings'); pg.wait_for_timeout(500)
    menu = txt(pg, '#settings-body') if pg.query_selector('#settings-body') else pg.inner_text('body')
    check('S1 설정 메뉴: 오토 모드 설정 · 프로 모드 설정 따로', '오토 모드 설정' in menu and '프로 모드 설정' in menu and '오토 모드·프로 모드' not in menu, menu[:200])
    pg.goto(URL + '#auto'); pg.wait_for_timeout(600)
    check('S2 오토 설정엔 날씨별 배율 칸 없음 · 프로 설정으로 가는 버튼', pg.query_selector('#auto-body #f-wc') is None and pg.query_selector('#auto-body #f-pro') is None and pg.query_selector('#auto-body [data-act="pro"]') is not None)
    pb = idb(pg, 'settings')['pro']
    pg.click('#auto-body [data-act="save"]'); pg.wait_for_timeout(500)
    s0 = idb(pg, 'settings')['pro']
    check('S3 오토 설정 저장해도 프로 설정 그대로', s0 == pb, json.dumps(s0)[:160])
    pg.click('#auto-body [data-act="pro"]'); pg.wait_for_timeout(600)
    check('S4 오토 설정의 버튼 → 프로 모드 설정 화면', location_hash(pg) == '#pro' and pg.query_selector('#wxlev #f-wc') is not None)
    pg.fill('#f-wc', '27'); pg.fill('#f-ws', '8'); pg.check('#f-pro')
    pg.evaluate("() => window.dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(1500)
    check('S5 고치는 중엔 화면이 다시 그려져도 쓴 숫자 그대로', pg.input_value('#f-wc') == '27' and pg.input_value('#f-ws') == '8')
    pg.click('[data-act="wxsave"]'); pg.wait_for_timeout(500)
    s1 = idb(pg, 'settings')['pro']
    check('S6 날씨별 배율 저장(켬 · 맑음 27 · 폭풍 8) · 다른 프로 설정 그대로', s1['on'] is True and s1['levByWeather'] == {**pb['levByWeather'], 'clear': 27, 'storm': 8} and s1['news'] is True and s1['web'] is True, json.dumps(s1)[:200])
    check('R17 오류 없음', not errs, str(errs[:2]))
    ctx.close()

    # ── 2. 거미줄 진입 + 폭풍 비중 줄임(모의 오토) ──
    m, ctx, pg, errs = setup(b, {'pro': {'web': True, 'webN': 10, 'stormOn': True, 'stormFirstCut': 30}})
    pg.click('[data-mode=trade]'); pg.wait_for_timeout(600)
    pg.click('[data-act=autostart]'); pg.wait_for_timeout(300); confirm(pg)
    c = signal_bar(m); pg.wait_for_timeout(2500)
    p1 = ppos(pg); run = idb(pg, 'run'); t = (run.get('trades') or {}).get('BTCUSDT') or {}
    w = t.get('web') or {}
    op = [l for l in logs(pg) if '1차 진입' in l]
    check('W1 신호 → 거미줄 1/10칸만 먼저 진입', p1 and w.get('n') == 10 and w.get('done') == 1 and abs(p1['size'] - w['slice']) < 1e-9 and op and '거미줄 1/10칸 먼저' in op[0], (op[:1], w))
    an_storm = op and '폭풍이라 30% 줄임' in op[0]
    margin = float(op[0].split('다 채우면 ')[1].split(' ')[0]) if op else 0
    check('W2 폭풍이면 1차 증거금 30% 줄임(잔고 10,000 × 10% × 0.7 ≈ 700)', an_storm and abs(margin - 700) < 25, op[:1])
    check('W3 오토 카드에 거미줄 1/10칸', '거미줄 1/10칸' in txt(pg, '#autocard'), txt(pg, '#autocard')[:200])
    # 2.5칸만큼 밀림 → 15초 점검에 3칸까지
    px = round(w['first'] - w['gap'] * 2.5, 1)
    m.price('BTCUSDT', px); pg.wait_for_timeout(800); ff(pg, 16); pg.wait_for_timeout(1500)
    p2 = ppos(pg); w2 = ((idb(pg, 'run').get('trades') or {}).get('BTCUSDT') or {}).get('web') or {}
    fl = [l for l in logs(pg) if '거미줄 3/10칸 채움' in l]
    check('W4 밀린 만큼 채움(3/10칸) · 크기 3배', w2.get('done') == 3 and p2 and abs(p2['size'] - 3 * w['slice']) < 1e-6 and fl and '밀린 만큼' in fl[0], (w2.get('done'), p2 and p2['size'], logs(pg)[:2]))
    check('W5 채운 뒤 익절을 새 평단 기준으로', p2 and p2['tp'] and abs(p2['tp'] - p2['avg'] * 1.005) < 2, p2 and (p2['tp'], p2['avg']))
    ff(pg, 16); pg.wait_for_timeout(800)
    check('W6 같은 가격이면 더 안 채움', (((idb(pg, 'run').get('trades') or {}).get('BTCUSDT') or {}).get('web') or {}).get('done') == 3)
    # 5분 지나고 지금 값이 평단보다 낮음(롱에 유리) → 남은 칸 다 채움
    px2 = round(p2['avg'] - w['gap'] * 0.3, 1)
    m.price('BTCUSDT', px2); pg.wait_for_timeout(800); ff(pg, 5 * 60); pg.wait_for_timeout(1500)
    p3 = ppos(pg); w3 = ((idb(pg, 'run').get('trades') or {}).get('BTCUSDT') or {}).get('web') or {}
    fl2 = [l for l in logs(pg) if '거미줄 10/10칸 채움' in l]
    check('W7 5분 지나 평단에 유리 → 10/10칸 다 채움', w3.get('done') == 10 and p3 and abs(p3['size'] - 10 * w['slice']) < 1e-6 and fl2 and '5분 지나 평단에 유리해서' in fl2[0], (w3.get('done'), logs(pg)[:2]))
    st = idb(pg, 'run').get('webStat') or {}
    check('W8 거미줄로 본 이득 기록(n 1 · 다 채움 1 · 이득 +)', st.get('n') == 1 and st.get('full') == 1 and st.get('gain', 0) > 0, st)
    pg.goto(URL + '#pro'); pg.wait_for_timeout(800)
    check('W9 프로 화면에 이득 금액 · 열린 포지션 1개', txt(pg, '#web-gain').startswith('+$') and '1개' in txt(pg, '[data-feat="multi"]'), txt(pg, '#web-gain'))
    check('W10 오류 없음', not errs, str(errs[:2]))
    ctx.close()

    # ── 3. 멀티 포지션 끔: 한 번에 한 코인만 ──
    m, ctx, pg, errs = setup(b, {'auto': {'symbols': ['BTCUSDT', 'ETHUSDT']}, 'pro': {'multi': False}})
    pg.click('[data-mode=trade]'); pg.wait_for_timeout(600)
    pg.click('[data-act=autostart]'); pg.wait_for_timeout(300); confirm(pg)
    signal_bar(m); pg.wait_for_timeout(2500)
    check('M1 BTC 먼저 진입', ppos(pg) is not None, str(logs(pg)[:2]))
    signal_bar(m, 'ETHUSDT'); pg.wait_for_timeout(2500)
    sk = [l for l in logs(pg) if '멀티 포지션이 꺼져 있어 건너뜀' in l]
    check('M2 ETH 신호는 건너뜀(기록 남김)', ppos(pg, 'ETHUSDT') is None and sk and 'BTC 포지션 관리 중' in sk[0], str(logs(pg)[:3]))
    check('M3 오류 없음', not errs, str(errs[:2]))
    ctx.close()
    # 멀티 켬(기본)이면 둘 다
    m, ctx, pg, errs = setup(b, {'auto': {'symbols': ['BTCUSDT', 'ETHUSDT']}})
    pg.click('[data-mode=trade]'); pg.wait_for_timeout(600)
    pg.click('[data-act=autostart]'); pg.wait_for_timeout(300); confirm(pg)
    signal_bar(m); pg.wait_for_timeout(2500); signal_bar(m, 'ETHUSDT'); pg.wait_for_timeout(2500)
    check('M4 멀티 켬이면 BTC·ETH 둘 다 진입', ppos(pg) is not None and ppos(pg, 'ETHUSDT') is not None, str(logs(pg)[:3]))
    ctx.close()

    # ── 3b. 폭풍 비중 줄임을 켜도 '규칙+회의' 모드의 회의 진입 크기는 그대로(예전과 같음) ──
    m, ctx, pg, errs = setup(b, {'auto': {'source': 'both', 'tf': '5', 'officeTf': '5', 'maxTrades': 10, 'follow': 'off'}, 'pro': {'stormOn': True, 'stormFirstCut': 30}}, bear=True)
    pg.click('[data-mode=trade]'); pg.wait_for_timeout(600)
    pg.click('[data-act=autostart]'); pg.wait_for_timeout(300); confirm(pg)
    cur = m.last(); m.bar('BTCUSDT', cur + 3, cur); pg.wait_for_timeout(4000)
    op = [l for l in logs(pg) if l.startswith('[회의]') and '진입 ·' in l]
    mg = float(op[0].split('증거금 ')[1].split(' ')[0]) if op else 0
    check('S1 폭풍 비중 줄임 켬 + 폭풍이어도 규칙+회의 모드의 회의 진입은 1차 비중 그대로(잔고 10,000 × 10% ≈ 1,000)', op and '폭풍이라' not in op[0] and abs(mg - 1000) < 30, op[:1] or logs(pg)[:3])
    check('S2 오류 없음', not errs, str(errs[:2]))
    ctx.close()

    # ── 4. 회의 분석 근거 창(차트·뉴스·토론) ──
    m, ctx, pg, errs = setup(b, None, bear=True)
    pg.click('[data-mode=office]'); pg.wait_for_timeout(500)
    pg.click('#meet-btn'); pg.wait_for_timeout(27000)
    btn = pg.query_selector('#ev-btn')
    check('E1 판정 뒤 "분석 근거 보기" 버튼', btn is not None and '분석 근거' in btn.inner_text())
    if btn:
        btn.click(); pg.wait_for_timeout(1500)
        ev = txt(pg, '.evmodal')
        for k, name in [('1H 박스', 'E2 1H 박스'), ('볼린저(20,2σ) 상단', 'E3 볼린저 상단·하단·중심'), ('EMA 20/50/200', 'E4 EMA 20/50/200'), ('15분 모멘텀', 'E5 15분 모멘텀'), ('거래량 20봉 평균 대비', 'E6 거래량 20봉 평균 대비'), ('20일선 대비', 'E7 15분봉 20선·20일선'), ('보고서 점수 합계', 'E8 실제 판정 근거(보고서 점수 합계) 표시')]:
            check(name, k in ev, ev[:300])
        check('E9 뉴스 근거(서버에서 받아 출처·제목·원문 링크)', '코인데스크' in ev and '9만 달러' in ev and m.news_hits >= 1, ev[ev.find('뉴스 근거'):][:200])
        links = pg.eval_on_selector_all('.evmodal .ev-nw a', 'els => els.map(e => e.getAttribute("href"))')
        check('E10 https 링크만(javascript: 링크는 빼고) · 제목의 태그는 글자로', links == ['https://example.com/a'] and '<b>나쁜</b>' in ev, str(links))
        deb = txt(pg, '.evmodal .ev-debate')
        check('E11 토론 결론(매수·매도 근거, 이모티콘·BULL·BEAR 글자 없음)', '매수 근거' in deb and '매도 근거' in deb and 'BULL' not in deb and 'BEAR' not in deb and '🐂' not in deb and '🐻' not in deb, deb[:120])
        secs = pg.eval_on_selector_all('.evmodal .ev-sec', 'els => els.map(e => e.textContent)')
        check('E14 뉴스 반영 끔(기본): 판정엔 안 씀 · 켜는 곳 안내 · ▲▼ 표시 없음 · 회의에 뉴스 단계 없음', '참고용(판정엔 안 씀)' in ev and "'뉴스 반영'을 켜면" in ev and pg.query_selector('.evmodal .ev-tone') is None and not any('뉴스(최근' in x['text'] for x in (idb(pg, 'meets') or {}).get('BTCUSDT', {}).get('steps', [])) and (idb(pg, 'meets') or {}).get('BTCUSDT', {}).get('ev', {}).get('score', {}).get('news') is None)
        check('E11b 토론 결론이 맨 위(차트·뉴스 근거보다 먼저)', len(secs) == 3 and '토론 결론' in secs[0] and '차트 근거' in secs[1] and '뉴스 근거' in secs[2], str(secs))
        pg.click('.evmodal [data-evx]'); pg.wait_for_timeout(400)
        check('E12 × 누르면 닫힘', pg.query_selector('.evmodal:not([hidden])') is None)
    check('E13 오류 없음', not errs, str(errs[:2]))
    ctx.close()

    # ── 4b. 뉴스 반영 켬: 회의가 뉴스를 판정에 넣음(나쁜 4 · 좋은 1 · 섞임 1 → 뉴스 점수 -1 × 0.4) ──
    BADNEWS = [
        {'title': '비트코인 급락…알트코인도 하락', 'src': 'A', 'link': 'https://example.com/1'},
        {'title': '거래소 해킹 우려 확산', 'src': 'B', 'link': 'https://example.com/2'},
        {'title': '비트코인 ETF 대규모 유출', 'src': 'C', 'link': 'https://example.com/3'},
        {'title': '레버리지 포지션 대량 청산', 'src': 'D', 'link': 'https://example.com/4'},
        {'title': '이더리움 5% 올라', 'src': 'E', 'link': 'https://example.com/5'},
        {'title': '솔라나 급락 뒤 반등', 'src': 'F', 'link': 'https://example.com/6'},
    ]
    m, ctx, pg, errs = setup(b, {'pro': {'news': True}}, bear=True, news_items=BADNEWS)
    pg.click('[data-mode=office]'); pg.wait_for_timeout(500)
    h0 = m.news_hits
    pg.click('#meet-btn'); pg.wait_for_timeout(27000)
    mt = (idb(pg, 'meets') or {}).get('BTCUSDT', {})
    nst = [x['text'] for x in mt.get('steps', []) if '뉴스(최근' in x['text']]
    check('N3 뉴스 반영 켬 → 회의가 뉴스를 받아 이슈 분석 단계에서 보고(좋은 1 · 나쁜 4 → -1)', m.news_hits > h0 and nst and '좋은 뉴스 1개 · 나쁜 뉴스 4개 → 뉴스 점수 -1' in nst[0], str(nst)[:160])
    sc = mt.get('ev', {}).get('score', {})
    check('N4 판정 점수에 뉴스 -1 들어감(합계 = 보고서·토론·규칙 + 뉴스×0.4)', sc.get('news') == -1 and mt.get('ev', {}).get('news', {}).get('down') == 4, json.dumps(sc)[:200])
    pg.click('#ev-btn'); pg.wait_for_timeout(1500)
    ev = txt(pg, '.evmodal')
    tones = pg.eval_on_selector_all('.evmodal .ev-tone', 'els => els.map(e => e.textContent.trim())')
    check('N5 분석 근거 창: 판정에 반영(뉴스 -1×0.4) · 점수 줄에 뉴스 · 제목마다 ▲▼(섞인 제목은 표시 없음)', '판정에 반영(뉴스 점수 -1×0.4)' in ev and '뉴스 -1.0×0.4' in ev and tones.count('▼') == 4 and tones.count('▲') == 1, str(tones) + ev[ev.find('뉴스 근거'):][:120])
    check('N6 오류 없음', not errs, str(errs[:2]))
    ctx.close()
    b.close()

ok = sum(1 for r in results if r[1])
print(f'\n총 {len(results)}개 중 통과 {ok}개')
