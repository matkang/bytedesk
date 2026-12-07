# 모든 포지션 한 번에 닫기(잔액 카드 버튼) 점검
import json, sys, time
from playwright.sync_api import sync_playwright
from mock import Mock, serve, APIKEY, SECRET

PORT = 8167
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

def start_auto(pg):
    pg.click('[data-act=autostart]'); pg.wait_for_timeout(300); confirm(pg)

def ff(pg, sec):
    pg.clock.run_for(int(sec * 1000)); pg.wait_for_timeout(400)

def signal_bar(m, sym='BTCUSDT'):
    last = m.bars[-1][4]; c = last + 4200
    m.price(sym, c); m.bar(sym, last, c, h=c + 10, l=last - 10)
    return c

def push(m, pg, price, sym='BTCUSDT'):
    m.price(sym, price); pg.wait_for_timeout(300); m.bar(sym, price + 3, price); pg.wait_for_timeout(1500)

def order(pg, sym):
    pg.click(f'#coins [data-sym={sym}]'); pg.wait_for_timeout(600)
    pg.click('[data-act=order]'); pg.wait_for_timeout(300); confirm(pg); pg.wait_for_timeout(800)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    m, ctx, pg, errs = setup(b, {'auto': {}})
    check('C0 포지션 없으면 버튼 없음', pg.query_selector('#closeall') is None)
    order(pg, 'BTCUSDT'); order(pg, 'ETHUSDT')
    pos = (idb(pg, 'paper') or {}).get('pos', {})
    check('C1 포지션 2개(BTC·ETH)', set(pos) == {'BTCUSDT', 'ETHUSDT'}, str(list(pos)))
    pg.wait_for_timeout(1500)
    btn = pg.query_selector('#closeall')
    check('C2 잔액 카드에 "모든 포지션 한 번에 닫기 (2개)"', btn and '(2개)' in btn.inner_text(), btn.inner_text() if btn else '')
    pg.click('#closeall'); pg.wait_for_timeout(300); sh = pg.inner_text('#sheet'); pg.click('#sheet [data-r="0"]'); pg.wait_for_timeout(500)
    check('C3 확인창에 두 코인 · 취소하면 그대로', 'BTC 롱' in sh and 'ETH 롱' in sh and '시장가' in sh and len((idb(pg, 'paper') or {})['pos']) == 2, sh[:160])
    h0 = len((idb(pg, 'paper') or {}).get('hist', []))
    pg.click('#closeall'); pg.wait_for_timeout(300); confirm(pg); pg.wait_for_timeout(2000)
    st = idb(pg, 'paper')
    check('C4 확인하면 전부 닫힘 · 기록 2개', not st['pos'] and len(st['hist']) == h0 + 2, str(list(st['pos'])))
    _t = pg.inner_text('#toast') if pg.query_selector('#toast') else ''
    check('C5 닫은 뒤 버튼 사라짐 · 알림', pg.query_selector('#closeall') is None and ('모두 닫았어요' in _t or '닫혔어요' in _t), f"btn {pg.query_selector('#closeall') is not None} toast {_t[:60]}")
    check('C6 수동 닫음 기록', sum('전부 닫음' in l for l in logs(pg)) >= 2, str(logs(pg)[:3]))
    # 오토가 켜져 있으면 확인창에 "다시 들어갈 수 있어요 · 일시정지" 안내
    start_auto(pg); order(pg, 'BTCUSDT'); pg.wait_for_timeout(1500)
    pg.click('#closeall'); pg.wait_for_timeout(300); sh = pg.inner_text('#sheet'); pg.click('#sheet [data-r="0"]'); pg.wait_for_timeout(300)
    check('C7 오토 켜짐 → 확인창에 일시정지 안내', '일시정지' in sh and '다시 들어가요' in sh, sh[-120:])
    pg.click('#hold-btn'); pg.wait_for_timeout(300); confirm(pg); pg.wait_for_timeout(500)
    pg.click('#closeall'); pg.wait_for_timeout(300); sh = pg.inner_text('#sheet'); confirm(pg); pg.wait_for_timeout(1500)
    check('C8 일시정지 중이면 "새로 들어가지 않아요" · 닫힘', '새로 들어가지 않아요' in sh and not (idb(pg, 'paper') or {})['pos'], sh[-80:])
    check('C9 오류 없음', not errs, str(errs[:2]))
    b.close()
srv.shutdown()
n = len(results); ok = sum(1 for r in results if r[1])
print(f'총 {n}개 중 통과 {ok}개, 실패 {n - ok}개')
