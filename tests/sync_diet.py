# 서버 데이터 아끼기: 4초마다 칸 이름·번호만 받고 바뀐 칸만 내용까지 받는지(가짜 서버가 select·key=in. 필터를 진짜처럼 처리)
import json, time, base64, re
from urllib.parse import unquote
from playwright.sync_api import sync_playwright
from mock import Mock, serve
PORT = 8191; URL = f'http://127.0.0.1:{PORT}/'
srv = serve(PORT); res = []
def check(n, ok, d=''): res.append(ok); print(('PASS ' if ok else 'FAIL ') + n + (f'  — {d}' if d else ''), flush=True)
BASE = 'https://ywpdwcnzkykbbqocgzew.supabase.co'
now = int(time.time() * 1000)
def jwt(sub): h = base64.urlsafe_b64encode(b'{"alg":"HS256"}').decode().rstrip('='); p = base64.urlsafe_b64encode(json.dumps({'sub': sub}).encode()).decode().rstrip('='); return f'{h}.{p}.sig'
def iso(): return time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime()) + f'.{int(time.time() * 1e6) % 1000000:06d}+00:00'
big = [{'t': now - i * 1000, 'kind': 'info', 'sym': None, 'text': f'기록 {i} ' + 'x' * 80} for i in range(300)]
KV = {
    'logs': {'value': big, 'rev': 3, 'updated_at': iso()},
    'paper': {'value': {'start': 10000, 'balance': 10000, 'pos': {}, 'levs': {}, 'hist': [], 'at': 1}, 'rev': 2, 'updated_at': iso()},
    'beat': {'value': {'at': now, 'ms': 100, 'note': '{}'}, 'rev': 9, 'updated_at': iso()},
}
REQ = []
def handle(route):
    req = route.request; u = req.url
    def ok(v, st=200): route.fulfill(status=st, content_type='application/json', body=json.dumps(v), headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'})
    if req.method == 'OPTIONS': return ok({})
    if '/rest/v1/kv' in u and req.method == 'GET':
        q = unquote(u.split('?', 1)[1]) if '?' in u else ''
        sel = (re.search(r'select=([^&]+)', q) or [None, 'key,value,rev,updated_at'])[1].split(',')
        keys = re.search(r'key=in\.\(([^)]*)\)', q)
        one = re.search(r'key=eq\.(\w+)', q)
        names = keys[1].split(',') if keys else [one[1]] if one else list(KV)
        rows = [{c: (k if c == 'key' else KV[k][c]) for c in sel} for k in names if k in KV]
        body = json.dumps(rows); REQ.append({'url': q, 'bytes': len(body), 'value': 'value' in sel, 'keys': [r['key'] for r in rows]})
        return ok(rows)
    if '/rest/v1/trades' in u or '/rpc/' in u: return ok([])
    if '/functions/v1/bd/act' in u: return ok({'ok': True, 'results': [], 'tg': {'on': False}})
    return ok({})
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    m = Mock(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    sess = json.dumps({'access': jwt('user-1'), 'refresh': 'y', 'exp': now + 86400000, 'email': 'me@example.com'})
    ctx.add_init_script(f"localStorage.setItem('guideSeen','1');localStorage.setItem('welcomed','true');localStorage.setItem('ibClosed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('cloudSess', JSON.stringify({sess}));")
    m.attach(ctx); ctx.route(BASE + '/**', handle)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(3000)
    first = [r for r in REQ if r['value']]
    check('D1 처음엔 전부 받음', first and set(first[0]['keys']) >= {'logs', 'paper', 'beat'}, str([r['keys'] for r in first[:2]]))
    n0 = len(REQ); pg.wait_for_timeout(9000)
    later = REQ[n0:]
    heads = [r for r in later if not r['value']]
    full = [r for r in later if r['value']]
    check('D2 바뀐 게 없으면 이름·번호만(내용 안 받음)', len(heads) >= 2 and not full, f'목록 {len(heads)}번 · 내용 {len(full)}번')
    check('D3 이름·번호만 받는 건 전부 받는 것의 1/20 아래', heads and first and max(r['bytes'] for r in heads) * 20 < first[0]['bytes'], f"{heads[0]['bytes'] if heads else '-'}B vs {first[0]['bytes'] if first else '-'}B")
    # 서버가 기록(logs)을 고침 → 그 칸만 받음 · 화면에 반영
    KV['logs'] = {'value': [{'t': int(time.time() * 1000), 'kind': 'info', 'sym': None, 'text': '서버가 새로 쓴 기록 ZZ'}] + big[:50], 'rev': 4, 'updated_at': iso()}
    n1 = len(REQ); pg.wait_for_timeout(5000)
    got = [r for r in REQ[n1:] if r['value']]
    check('D4 바뀐 칸(logs)만 내용까지 받음', got and all(r['keys'] == ['logs'] for r in got), str([r['keys'] for r in got]))
    lg = pg.evaluate("() => new Promise(r=>{const q=indexedDB.open('bytedesk');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('logs');g.onsuccess=()=>r(g.result)}})")
    check('D5 이 기기에 새 기록 반영', lg and lg[0]['text'] == '서버가 새로 쓴 기록 ZZ', str(lg[:1]))
    # 번호(rev)는 그대로인데 고친 시각만 바뀐 칸(키 금고처럼)도 알아챔
    KV['keyvault'] = {'value': {'ct': 'a', 'iv': 'b'}, 'rev': 1, 'updated_at': iso()}
    n2 = len(REQ); pg.wait_for_timeout(5000)
    KV['keyvault'] = {'value': {'ct': 'c', 'iv': 'd'}, 'rev': 1, 'updated_at': iso()}
    n3 = len(REQ); pg.wait_for_timeout(5000)
    check('D6 번호가 같아도 고친 시각이 바뀌면 다시 받음', any(r['keys'] == ['keyvault'] for r in REQ[n2:n3] if r['value']) and any(r['keys'] == ['keyvault'] for r in REQ[n3:] if r['value']), str([r['keys'] for r in REQ[n2:] if r['value']]))
    # 지워진 칸은 사라짐
    del KV['keyvault']
    pg.wait_for_timeout(5000)
    check('D7 서버에서 지운 칸은 이 기기에서도 없음', pg.evaluate("import('/js/cloud.js').then(c => c.vault())") is None)
    check('D8 오류 없음', not errs, str(errs[:2]))
    b.close()
srv.shutdown()
print(f'\n총 {len(res)}개 중 통과 {sum(res)}개')
