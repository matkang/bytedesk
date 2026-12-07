# 익절·손절 다시 걸기 버튼에 지금 % 표시 · 일시정지되면 "일시정지됨" 문구
import json, sys, time
from playwright.sync_api import sync_playwright
from mock import Mock, serve, APIKEY, SECRET

PORT = 8169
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

def bearish(m, ctx):
    orig = m.handle
    def h(route):
        H = {'access-control-allow-origin': '*', 'content-type': 'application/json'}
        u = route.request.url
        if '/v5/market/account-ratio' in u: return route.fulfill(status=200, headers=H, body=json.dumps(m.ok({'list': [{'buyRatio': '0.72', 'sellRatio': '0.28', 'timestamp': '1'}]})))
        if '/v5/market/open-interest' in u: return route.fulfill(status=200, headers=H, body=json.dumps(m.ok({'list': [{'openInterest': str(60000 - i * 300), 'timestamp': str(i)} for i in range(25)]})))
        return orig(route)
    m.handle = h

def setup(b, settings=None, bear=False, extra_init=''):
    m = Mock()
    if bear: bearish(m, None)
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script("localStorage.setItem('guideSeen','1');localStorage.setItem('welcomed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('ibClosed','true');" + extra_init)
    m.attach(ctx)
    if bear:
        ctx.route('https://api.alternative.me/**', lambda r: r.fulfill(status=200, headers={'access-control-allow-origin': '*', 'content-type': 'application/json'}, body=json.dumps({'data': [{'value': '80', 'value_classification': 'Extreme Greed'}]})))
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install()
    pg.goto(URL); pg.wait_for_timeout(1500)
    if settings:
        cur = idb(pg, 'settings') or {}
        a = {**{'source': 'rule', 'follow': 'off', 'symbols': ['BTCUSDT'], 'maxSymbols': 3, 'lev': 20, 'firstPct': 10, 'tpPct': 10, 'maxTrades': 20, 'hours': 12, 'skipWeak': False, 'btcAlign': False, 'officeConfirm': 1, 'officeMinConf': 50, 'autoSl': True, 'slAfterStage': 4, 'slDistPct': 90, 'rsiLow': 30, 'rsiHigh': 70, 'maxMovePct': 1,
                  'dca': [{'stage': 2, 'lossPct': 25, 'cond': 'rsi', 'forcePct': 40, 'sizePct': 15}, {'stage': 3, 'lossPct': 40, 'cond': 'bb', 'forcePct': 60, 'sizePct': 33}, {'stage': 4, 'lossPct': 60, 'cond': 'bb', 'forcePct': 80, 'sizePct': 50}]},
             **settings.get('auto', {})}
        put(pg, 'settings', {'auto': a, 'pro': {**{'on': False, 'levByWeather': {'clear': 25, 'cloudy': 20, 'storm': 10}, 'stormFirstCut': 30}, **settings.get('pro', {})}})
        pg.reload(); pg.wait_for_timeout(1500)
    pg.click('[data-mode=trade]'); pg.wait_for_timeout(600)
    return m, ctx, pg, errs


def order(pg, sym):
    pg.click(f'#coins [data-sym={sym}]'); pg.wait_for_timeout(600)

def pos(avg, tp, sl, side='long', lev=20):
    return {'side': side, 'size': 0.01, 'avg': avg, 'firstAvg': avg, 'lev': lev, 'tp': tp, 'sl': sl, 'realized': 0, 'exitValue': 0, 'exitQty': 0, 'openedAt': int(time.time() * 1000), 'adds': 0, 'maxSize': 0.01, 'maxMargin': avg * 0.01 / lev}

def chips(pg, act):
    return pg.evaluate("a => [...document.querySelectorAll(`#poscard [data-act=${a}]`)].map(b => ({v: b.dataset.v, on: b.classList.contains('on'), now: !!b.dataset.now, t: b.textContent}))", act)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    m, ctx, pg, errs = setup(b)
    px = m.last()
    # 롱 20배 · 익절 = 평단 +2.5%(=50%) · 손절 = 평단 -1.87%(=37.4%)
    put(pg, 'paper', {'start': 10000, 'balance': 10000, 'pos': {'BTCUSDT': pos(px, round(px * 1.025, 1), round(px * (1 - 0.374 / 20), 1))}, 'levs': {}, 'hist': [], 'at': 0, 'since': 0})
    pg.reload(); pg.wait_for_timeout(1500); pg.click('[data-mode=trade]'); pg.wait_for_timeout(500); order(pg, 'BTCUSDT'); pg.wait_for_timeout(500)
    tp = chips(pg, 'tp'); sl = chips(pg, 'slr')
    now_tp = [c for c in tp if c['now']]
    check('P1 익절 라벨에 "지금 50%"', '지금 50%' in pg.inner_text('#tpnow'), pg.inner_text('#tpnow'))
    check('P2 익절 50% 버튼만 노란 테두리 · 채우기·글자 없음', [c['v'] for c in now_tp] == ['50'] and now_tp[0]['t'] == '50%' and not any(c['on'] for c in tp), json.dumps(now_tp))
    now_sl = [c for c in sl if c['now']]
    check('P3 손절 사이 값(37.4%) → 가장 가까운 40% 버튼에 테두리 · 글자 그대로', [c['v'] for c in now_sl] == ['40'] and now_sl[0]['t'] == '40%' and not any(c['on'] for c in sl), json.dumps(now_sl))
    if __import__('os').environ.get('SHOT'): pg.query_selector('#poscard').screenshot(path=__import__('os').environ['SHOT'] + '/pos.png')
    check('P4 손절 라벨에 "지금 37.4%"', '지금 37.4%' in pg.inner_text('#slnow'), pg.inner_text('#slnow'))
    # 숏 · 익절 없음 · 손절 10%
    put(pg, 'paper', {'start': 10000, 'balance': 10000, 'pos': {'BTCUSDT': pos(px, 0, round(px * (1 + 0.10 / 20), 1), side='short')}, 'levs': {}, 'hist': [], 'at': 0, 'since': 0})
    pg.reload(); pg.wait_for_timeout(1500); pg.click('[data-mode=trade]'); pg.wait_for_timeout(500); order(pg, 'BTCUSDT'); pg.wait_for_timeout(500)
    tp = chips(pg, 'tp'); sl = chips(pg, 'slr')
    check('P5 익절 없으면 "없앰"이 노랗게 · 라벨 "지금 없음"', [c['v'] for c in tp if c['now']] == ['0'] and '지금 없음' in pg.inner_text('#tpnow'), json.dumps([c for c in tp if c['on']]))
    check('P6 숏도 손절 10% 버튼 노랗게', [c['v'] for c in sl if c['now']] == ['10'] and '지금 10%' in pg.inner_text('#slnow'), pg.inner_text('#slnow'))
    # 바꾼 뒤 표시도 바뀜: 익절 30% 다시 걸기
    pg.click('#poscard [data-act=tp][data-v="30"]'); pg.wait_for_timeout(1200)
    tp = chips(pg, 'tp')
    check('P7 익절 30%로 다시 걸면 30% 버튼으로 옮겨감', [c['v'] for c in tp if c['now']] == ['30'] and '지금 30%' in pg.inner_text('#tpnow'), pg.inner_text('#tpnow'))
    # 일시정지 문구
    now = int(time.time() * 1000)
    put(pg, 'run', {'on': True, 'env': 'paper', 'hold': True, 'startedAt': now, 'until': 0, 'symbols': ['BTCUSDT'], 'maxTrades': 20, 'count': 0, 'day': '', 'trades': {}})
    pg.reload(); pg.wait_for_timeout(1500); pg.click('[data-mode=trade]'); pg.wait_for_timeout(800)
    ab = pg.inner_text('#autobar'); card = pg.inner_text('#autocard')
    if __import__('os').environ.get('SHOT'): pg.query_selector('#autocard').screenshot(path=__import__('os').environ['SHOT'] + '/hold.png')
    check('H1 맨 위 띠 "⏸ 오토 일시정지됨" · "실행 중" 아님 · 점 멈춤', '오토 일시정지됨' in ab and '실행 중' not in ab and 'held' in (pg.get_attribute('#autobar', 'class') or ''), ab)
    check('H2 오토 카드 제목·줄·안내가 "일시정지됨"', '⏸ 오토 일시정지됨' in card and '일시정지됨(새 진입만 멈춤)' in card and '오토 모드 중' not in card and '⏸ 일시정지됨 —' in card, card[:160])
    put(pg, 'run', {'on': True, 'env': 'paper', 'hold': False, 'startedAt': now, 'until': 0, 'symbols': ['BTCUSDT'], 'maxTrades': 20, 'count': 0, 'day': '', 'trades': {}})
    pg.reload(); pg.wait_for_timeout(1500); pg.click('[data-mode=trade]'); pg.wait_for_timeout(800)
    ab = pg.inner_text('#autobar'); card = pg.inner_text('#autocard')
    check('H3 풀리면 예전 문구("오토 실행 중"·"오토 모드 중")', '오토 실행 중' in ab and '일시정지됨' not in ab and '오토 모드 중' in card and '일시정지됨' not in card and 'held' not in (pg.get_attribute('#autobar', 'class') or ''), ab)
    check('E0 버튼 크기 모두 같음', pg.evaluate("() => new Set([...document.querySelectorAll('#poscard [data-act=tp], #poscard [data-act=slr]')].map(b => b.offsetWidth + 'x' + b.offsetHeight)).size") == 1)
    check('E 화면 오류 없음', not errs, str(errs[:2]))
    b.close()

n = len(results); ok = sum(1 for r in results if r[1])
print(f'\n총 {n}개 중 통과 {ok}개, 실패 {n - ok}개')
srv.shutdown()
sys.exit(0 if ok == n else 1)
