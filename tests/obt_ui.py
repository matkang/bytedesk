# 회의 진입 백테스트(3.6.5): 버튼 → 판정 다시 열기 → 설정 비교 표 → 자세히 → 회의 설정만 오토에 쓰기
import json, time
from playwright.sync_api import sync_playwright
from mock import Mock, serve
PORT = 8171
URL = f'http://127.0.0.1:{PORT}/'
srv = serve(PORT)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  — {detail}' if detail else ''), flush=True)
IDB = "k => new Promise(r=>{const q=indexedDB.open('bytedesk');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get(k);g.onsuccess=()=>r(g.result===undefined?null:g.result)}})"
def idb(pg, k): return pg.evaluate(IDB, k)
def txt(pg, sel): return pg.inner_text(sel) if pg.query_selector(sel) else ''
def wait_done(pg, sec=240):
    for _ in range(sec * 2):
        if not pg.query_selector('[data-act=btoffice][disabled]') and ('끝' in txt(pg, '#bt-prog') or '실패' in txt(pg, '#bt-prog')): return True
        pg.wait_for_timeout(500)
    return False

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    m = Mock()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script("localStorage.setItem('guideSeen','1');localStorage.setItem('welcomed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('ibClosed','true');")
    m.attach(ctx)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.goto(URL + '#backtest'); pg.wait_for_timeout(500)
    check('O1 회의 진입 백테스트 버튼·설명', pg.query_selector('[data-act=btoffice]') is not None and '회의 진입 백테스트' in txt(pg, '#backtest-body'))
    # 코인 2개 · 1개월
    for s in ['SOLUSDT', 'XRPUSDT', 'DOGEUSDT']:
        if 'on' in (pg.get_attribute(f'[data-bsym={s}]', 'class') or ''): pg.click(f'[data-bsym={s}]')
    pg.click('[data-bdays="30"]'); pg.wait_for_timeout(200)
    t0 = time.time(); pg.click('[data-act=btoffice]')
    seen = ''
    for _ in range(60):
        p = txt(pg, '#bt-prog')
        if '회의 판정 다시 여는 중' in p: seen = p; break
        pg.wait_for_timeout(500)
    ok = wait_done(pg)
    prog = txt(pg, '#bt-prog')
    check('O2 판정 다시 여는 진행 표시', '회의 판정 다시 여는 중' in seen, seen)
    check('O3 끝남 · 회의 몇 번 열었는지', ok and '끝' in prog and '회의' in prog and '다시 열어 봄' in prog, f'{time.time() - t0:.0f}초 · {prog}')
    rows = pg.query_selector_all('.bt-cmp tbody tr')
    cmp = txt(pg, '.bt-cmp')
    check('O4 회의 설정 비교 표(지금 설정·추가 매수 끔·익절 거리 · 추세 거르기 · 📈 추세 눌림 35 3줄 · 손익비 칸)', len(rows) >= 11 and '지금 설정' in cmp and '추가 매수 끔' in cmp and '익절 거리 1.5배' in cmp and '추세 같은 방향만' in cmp and cmp.count('추세 눌림 35') == 5 and '손익비' in txt(pg, '.bt-cmp thead'), f'{len(rows)}줄')
    det = txt(pg, '#bt-detail')
    check('O5 지금 설정 요약이 회의 진입 설정', '회의 진입' in det and '확신도 65%↑' in det and '익절 = 손절 거리×2' in det, det[:200].replace('\n', ' '))
    check('O6 회의 추가 매수 줄', '회의 추가 매수한 거래' in det)
    n = pg.evaluate("(()=>{const t=[...document.querySelectorAll('.bt4 b')].map(b=>b.textContent);return parseInt(t[3])})()")
    check('O7 거래가 생김', n > 0, str(n))
    lst = txt(pg, '.bt-list') if pg.query_selector('.bt-list') else ''
    pg.click('details.card summary'); pg.wait_for_timeout(200)
    lst = txt(pg, '.bt-list')
    check('O8 거래 목록에 회의 표시', '회의' in lst, lst[:80])
    check('O9 지금 설정엔 쓰기 버튼 없음', pg.query_selector('[data-bapply]') is None)
    s0 = (idb(pg, 'settings') or {}).get('auto') or {'tf': '5', 'source': 'rule', 'lev': 20, 'tpPct': 50, 'rule': 'rsibb', 'exit': 'roe', 'firstPct': 10}
    idx = [i for i, r in enumerate(rows) if '익절 거리 1.5배' in r.inner_text()][0]
    pg.click(f'.bt-cmp tbody tr:nth-child({idx + 1})'); pg.wait_for_timeout(400)
    check('O10 줄 누르면 그 설정 자세히', '익절 거리 1.5배' in txt(pg, '#bt-detail') and pg.query_selector('[data-bapply]') is not None)
    pg.click('[data-bapply]'); pg.wait_for_timeout(300)
    check('O11 확인창: 회의 진입 값만 바꿈', '회의 진입 값만' in txt(pg, '#sheet'), txt(pg, '#sheet')[:150])
    pg.click('#sheet [data-r="1"]'); pg.wait_for_timeout(600)
    a = idb(pg, 'settings')['auto']
    same = all(a.get(k) == s0.get(k) for k in ['tf', 'source', 'lev', 'tpPct', 'rule', 'exit', 'firstPct'])
    check('O12 officeRr만 1.5로, 나머지 그대로', a.get('officeRr') == 1.5 and same, json.dumps({k: a.get(k) for k in ['officeRr', 'tf', 'source', 'lev', 'tpPct']}))
    # 두 번째: 저장해 둔 차트로(차트 다시 안 받음)
    rc = getattr(m, 'range_calls', 0) - getattr(m, 'min_calls', 0)
    pg.click('[data-act=btoffice]'); ok = wait_done(pg)
    rc2 = getattr(m, 'range_calls', 0) - getattr(m, 'min_calls', 0)
    check('O13 다시 돌리면 저장한 차트로', ok and rc2 == rc, f'{rc} → {rc2}')
    check('O14 바뀐 설정이 지금 설정(익절 거리 1.5)', '손절 거리×1.5' in txt(pg, '#bt-detail') and '익절 거리 3배' in txt(pg, '.bt-cmp'))
    # 회의 설정 72가지 찾기
    t0 = time.time(); pg.click('[data-act=btofind]')
    seen = ''
    for _ in range(240):
        p = txt(pg, '#bt-prog')
        if '회의 설정 찾는 중' in p: seen = p; break
        pg.wait_for_timeout(250)
    ok = wait_done(pg)
    rows = pg.query_selector_all('.bt-cmp tbody tr')
    cmp = txt(pg, '.bt-cmp')
    check('F1 72가지 찾는 진행 표시', '/72' in seen, seen)
    check('F2 끝 · 지금 설정 + 좋은 8개 + 승률 1등 + 추세 눌림 35 5줄(14~15줄)', ok and '72가지' in txt(pg, '#bt-prog') and 14 <= len(rows) <= 15 and '지금 설정' in rows[0].inner_text() and '추세 눌림 35' in rows[-1].inner_text(), f'{len(rows)}줄 · {time.time() - t0:.0f}초')
    check('F3 🏆 수익률 1등 · 🎯 승률 1등 표시', '🏆' in cmp and '🎯' in cmp and '승률 1등' in txt(pg, '#bt-out'))
    rets = pg.evaluate("[...document.querySelectorAll('.bt-cmp tbody tr')].slice(1,9).map(r=>parseFloat(r.children[3].textContent))")
    check('F4 찾은 설정은 손익비 순', all(rets[i] >= rets[i + 1] - 0.005 for i in range(len(rets) - 1)), str(rets))
    det = txt(pg, '#bt-detail')
    check('F5 처음 자세히 = 1등 설정 · 쓰기 버튼', '확신' in det and '익절×' in det and pg.query_selector('[data-bapply]') is not None, det[:80])
    nm = rows[1].inner_text()
    pg.click('[data-bapply]'); pg.wait_for_timeout(300); pg.click('#sheet [data-r="1"]'); pg.wait_for_timeout(600)
    a = idb(pg, 'settings')['auto']
    import re as _re
    mc = int(_re.search(r'확신 (\d+)', nm).group(1)); rr = float(_re.search(r'익절×([0-9.]+)', nm).group(1))
    check('F6 1등 설정을 오토에 씀(확신도·익절 거리·회의 거르기)', a.get('officeMinConf') == mc and float(a.get('officeRr')) == rr and a.get('officeTrend') == ('추세' in nm) and a.get('officeAgree') == (3 if '보고서3' in nm else 0) and a.get('tf') == '5', json.dumps({k: a.get(k) for k in ['officeMinConf', 'officeConfirm', 'officeRr', 'addMax', 'officeTrend', 'officeAgree']}) + ' ' + nm)
    # 📈 추세 눌림 35 줄 → 오토에 쓰기(규칙·진입 방식이 바뀜)
    rows = pg.query_selector_all('.bt-cmp tbody tr')
    pi = [i for i, r in enumerate(rows) if '추세 눌림 35 · 1차 10%' in r.inner_text()][0]
    pg.click(f'.bt-cmp tbody tr:nth-child({pi + 1})'); pg.wait_for_timeout(400)
    check('P1 추세 눌림 35 자세히 · 쓰기 버튼', '추세 눌림 35' in txt(pg, '#bt-detail') and '추세 눌림 35를 오토 모드에 쓰기' in txt(pg, '#bt-out'))
    pg.click('[data-bapply]'); pg.wait_for_timeout(300)
    check('P2 확인창: 회의 진입은 꺼진다고 안내', '회의 진입은 꺼져요' in txt(pg, '#sheet'))
    pg.click('#sheet [data-r="1"]'); pg.wait_for_timeout(600)
    a = idb(pg, 'settings')['auto']
    check('P3 오토: 규칙 추세 눌림 35 · 지표 규칙 · 1차 10% · 10배', a.get('rule') == 'trend35' and a.get('source') == 'rule' and a.get('firstPct') == 10 and a.get('lev') == 10, json.dumps({k: a.get(k) for k in ['rule', 'source', 'firstPct', 'lev']}))
    pg.goto(URL + '#auto'); pg.wait_for_timeout(500)
    check('P4 오토 설정 화면에 추세 눌림 35 선택 · 회의 거르기 칸', pg.eval_on_selector('#f-rule', 'e=>e.value') == 'trend35' and pg.query_selector('#f-otrend') is not None and pg.query_selector('#f-oagree') is not None)
    pg.check('#f-otrend'); pg.check('#f-oagree'); pg.click('[data-act=save]'); pg.wait_for_timeout(400)
    a = idb(pg, 'settings')['auto']
    check('P5 회의 거르기 저장', a.get('officeTrend') is True and a.get('officeAgree') == 3)
    a = idb(pg, 'settings')['auto']
    check('P5b 추세 눌림 쉬기·본전 칸(기본 끔)', pg.query_selector('#f-pwk') is not None and pg.query_selector('#f-pbe') is not None and not a.get('pullWeekend') and not a.get('pullBe'))
    pg.goto(URL + '#backtest'); pg.wait_for_timeout(400)
    pg.click('[data-act=btoffice]'); wait_done(pg)
    rows = pg.query_selector_all('.bt-cmp tbody tr')
    pi = [i for i, r in enumerate(rows) if '본전 지키기' in r.inner_text()][0]
    pg.click(f'.bt-cmp tbody tr:nth-child({pi + 1})'); pg.wait_for_timeout(400)
    pg.click('[data-bapply]'); pg.wait_for_timeout(300)
    check('P5c 쉬기+본전 줄 확인창 안내', '주말·잔잔할 때 쉬기 · 본전 지키기도 켜요' in txt(pg, '#sheet'))
    pg.click('#sheet [data-r="1"]'); pg.wait_for_timeout(600)
    a = idb(pg, 'settings')['auto']
    check('P5d 쉬기+본전 셋 다 켜짐', a.get('rule') == 'trend35' and a.get('pullWeekend') and a.get('pullLowVol') and a.get('pullBe'), json.dumps({k: a.get(k) for k in ['rule', 'pullWeekend', 'pullLowVol', 'pullBe']}))
    check('P5f 적용하면 쓰기 버튼이 "쓰는 중"으로 바뀜', pg.query_selector('#bt-out .btn.inuse') is not None and pg.query_selector('#bt-out [data-bapply]') is None and '쓰는 중' in txt(pg, '#bt-out'))
    pg.click('[data-act=btoffice]'); wait_done(pg)
    rows = pg.query_selector_all('.bt-cmp tbody tr')
    rt = [r.inner_text() for r in rows]
    check('P5g 추세 눌림 쓰는 중 다시 돌리면: 지금 설정 = 추세 눌림 · 회의 줄은 🏢 회의:', rt and '지금 설정' in rt[0].split(chr(10))[0] and any('🏢 회의:' in t for t in rt) and not any('쉬기 + 본전 지키기' in t for t in rt) and '추세 눌림' in txt(pg, '#bt-detail'), ' | '.join(t.split(chr(10))[0] for t in rt))
    pg.goto(URL + '#auto'); pg.wait_for_timeout(500)
    check('P5e 오토 설정 화면에 셋 다 체크', pg.is_checked('#f-pwk') and pg.is_checked('#f-plv') and pg.is_checked('#f-pbe'))
    pg.goto(URL + '#backtest'); pg.wait_for_timeout(400)
    pg.click('[data-act=btrun]'); pg.wait_for_timeout(1200)
    check('P6 규칙이 추세 눌림 35면 백테스트 실행 → 회의 진입 백테스트로', '회의 진입 백테스트로' in pg.inner_text('body') or '회의 판정' in txt(pg, '#bt-prog') or '추세 눌림' in txt(pg, '#bt-prog'))
    wait_done(pg)
    # 6개월 넘게 고르면 6개월로
    pg.click('[data-bdays="365"]'); pg.wait_for_timeout(200)
    pg.click('[data-act=btoffice]'); pg.wait_for_timeout(800)
    check('O15 1년 고르면 6개월로 돌린다고 알림', '6개월' in txt(pg, '#toast') or '6개월' in pg.inner_text('body'))
    ok = wait_done(pg, 400)
    check('O16 6개월도 끝남', ok and '끝' in txt(pg, '#bt-prog'), txt(pg, '#bt-prog'))
    check('O17 오류 없음', not errs, str(errs[:3]))
    b.close()
srv.shutdown()
print(f'총 {len(results)}개 중 통과 {sum(1 for r in results if r[1])}개')
