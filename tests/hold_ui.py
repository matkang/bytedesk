# 오토 일시정지(새 진입만 멈춤) 점검 — 가짜 시계로 일시정지 중 추가 진입·익절은 되고 새 진입은 안 되는지 확인
import json, sys, time
from playwright.sync_api import sync_playwright
from mock import Mock, serve, APIKEY, SECRET

PORT = 8163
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

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    m, ctx, pg, errs = setup(b, {'auto': {}})
    check('H0 오토 꺼져 있으면 일시정지 버튼 없음', pg.query_selector('#hold-btn') is None)
    start_auto(pg)
    signal_bar(m); pg.wait_for_timeout(2000)
    p1 = ppos(pg)
    check('H1 신호 → 1차 진입', p1 and p1['side'] == 'long', json.dumps(p1)[:80] if p1 else '')
    check('H2 오토 켜지면 일시정지 버튼', pg.query_selector('#hold-btn') is not None)
    pg.click('#hold-btn'); pg.wait_for_timeout(300); sh = pg.inner_text('#sheet'); pg.click('#sheet [data-r="0"]'); pg.wait_for_timeout(400)
    check('H3 확인창 · 취소하면 그대로', '일시정지할까요' in sh and not (idb(pg, 'run') or {}).get('hold'), sh[:80])
    pg.click('#hold-btn'); pg.wait_for_timeout(300); confirm(pg); pg.wait_for_timeout(500)
    run = idb(pg, 'run')
    check('H4 일시정지 켬 → run.hold · 기록 · 카드 표시 · 포지션·오토 그대로', run.get('hold') is True and run.get('on') and 'BTCUSDT' in run['trades'] and ppos(pg) and pg.query_selector('#hold-on') and any('오토 일시정지 —' in l for l in logs(pg)), str(logs(pg)[:2]))
    ff(pg, 4 * 60 + 5)
    cur = ppos(pg); push(m, pg, round(cur['avg'] * (1 - 45 / 100 / 20), 1))
    after = ppos(pg); st = idb(pg, 'run')['trades'].get('BTCUSDT', {}).get('stage')
    check('H5 일시정지 중에도 열린 포지션 추가 진입(2차)', after and st == 2 and after['size'] > cur['size'], f'stage {st}')
    check('H6 추가 진입 뒤 익절도 새 평단으로', after and abs(after['tp'] - after['avg'] * 1.005) < 2, f"tp {after['tp'] if after else ''}")
    pg.reload(); pg.wait_for_timeout(1500); pg.click('[data-mode=trade]'); pg.wait_for_timeout(800)
    check('H7 다시 열어도 일시정지 그대로', pg.query_selector('#hold-on') is not None and (idb(pg, 'run') or {}).get('hold'))
    m.price('BTCUSDT', round(after['tp'] + 5, 1)); pg.wait_for_timeout(1200); ff(pg, 50)
    stp = idb(pg, 'paper')
    check('H8 일시정지 중에도 익절 체결 · 오토 종료 기록', not ppos(pg) and stp['hist'][0]['reason'] == '익절' and 'BTCUSDT' not in idb(pg, 'run')['trades'], stp['hist'][0]['reason'] if stp['hist'] else '')
    n0 = len(stp['hist'])
    ff(pg, 5 * 60); signal_bar(m); pg.wait_for_timeout(2500)
    check('H9 일시정지 중 새 신호가 와도 새 진입 안 함', ppos(pg) is None and (idb(pg, 'run') or {}).get('on'), str(logs(pg)[:3]))
    pg.click('#hold-off'); pg.wait_for_timeout(800)
    run = idb(pg, 'run')
    check('H10 풀기 → hold 끔 · 기록 · 표시 사라짐', not run.get('hold') and pg.query_selector('#hold-on') is None and any('일시정지 풀림' in l for l in logs(pg)))
    ctx.close()
    # 풀면 다시 새 진입(새 창: 켜자마자 일시정지 → 풀고 → 다음 신호에 진입)
    m, ctx, pg, errs2 = setup(b, {'auto': {}})
    start_auto(pg)
    pg.click('#hold-btn'); pg.wait_for_timeout(300); confirm(pg); pg.wait_for_timeout(500)
    pg.click('#hold-off'); pg.wait_for_timeout(800)
    check('H10b 풀면 hold 끔', not (idb(pg, 'run') or {}).get('hold'))
    signal_bar(m); pg.wait_for_timeout(2500)
    check('H11 풀린 뒤 신호에 새 진입', ppos(pg) is not None, str(logs(pg)[:3]))
    pg.click('[data-act=autostop]'); pg.wait_for_timeout(500)
    start_auto(pg); pg.wait_for_timeout(500)
    check('H12 오토를 새로 켜면 일시정지 풀린 채로', not (idb(pg, 'run') or {}).get('hold') and pg.query_selector('#hold-btn') is not None)
    check('H13 오류 없음', not errs and not errs2, str((errs + errs2)[:2]))
    b.close()
srv.shutdown()
n = len(results); ok = sum(1 for r in results if r[1])
print(f'총 {n}개 중 통과 {ok}개, 실패 {n - ok}개')
