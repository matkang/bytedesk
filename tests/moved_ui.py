# 주소 이사(3.5.0): 예전 주소(/bytedesk/)로 열면 새 주소 안내 띠 · 예전 주소 파일이 없어져도(404) 저장본으로 열림
import http.server, socketserver, functools, threading, shutil, os, json
from playwright.sync_api import sync_playwright
from mock import Mock
ROOT = '/tmp/moved_site'; APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
shutil.rmtree(ROOT, ignore_errors=True)
for d in ['bytedesk', 'coindesk']:
    os.makedirs(f'{ROOT}/{d}')
    for f in ['index.html', 'app.css', 'sw.js', 'manifest.webmanifest', 'privacy.html', 'server.json']: shutil.copy(f'{APP}/{f}', f'{ROOT}/{d}/{f}')
    for f in ['js', 'icons', 'fonts']: shutil.copytree(f'{APP}/{f}', f'{ROOT}/{d}/{f}')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', 8137), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []
def check(n, ok, info=''): res.append(ok); print(('✅' if ok else '❌'), n, '' if ok else info)
m = Mock()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=__import__('mock').CHROME_PATH, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='allow')
    ctx.add_init_script("localStorage.setItem('guideSeen','1');localStorage.setItem('welcomed','true');localStorage.setItem('testNoAlert','1');localStorage.setItem('ibClosed','true')")
    m.attach(ctx); pg = ctx.new_page()
    pg.goto('http://127.0.0.1:8137/coindesk/'); pg.wait_for_timeout(2500)
    check('M1 새 주소에선 안내 띠 없음', pg.locator('#moved').count() == 0)
    pg.goto('http://127.0.0.1:8137/bytedesk/'); pg.wait_for_timeout(2500); pg.reload(); pg.wait_for_timeout(2500)
    check('M2 예전 주소로 열면 새 주소 안내 띠', pg.locator('#moved').count() == 1 and '주소가 바뀌었어요' in pg.inner_text('#moved'))
    href = pg.get_attribute('#moved a', 'href') or ''
    check('M3 안내 띠 링크 = /coindesk/', href.startswith('/coindesk/'), href)
    keys = pg.evaluate("caches.keys()")
    check('M4 저장본 이름에 주소가 붙음(두 주소가 서로 안 지움)', any(k.endswith('@/bytedesk/') for k in keys) and any(k.endswith('@/coindesk/') for k in keys), keys)
    shutil.rmtree(f'{ROOT}/bytedesk')  # 저장소 이름을 바꾸면 예전 주소는 404
    pg.reload(); pg.wait_for_timeout(3000)
    check('M5 예전 주소 파일이 없어져도 저장본으로 열리고 안내 띠', pg.locator('#moved').count() == 1 and pg.locator('nav, #tabs, .tabbar').count() > 0, pg.content()[:200])
    pg.click('#moved a'); pg.wait_for_timeout(2500)
    check('M6 안내 띠 누르면 새 주소로', '/coindesk/' in pg.url and pg.locator('#moved').count() == 0, pg.url)
    b.close()
srv.shutdown()
print(f'총 {len(res)}개 중 통과 {sum(res)}개')
