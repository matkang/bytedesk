// @ts-nocheck
// 서버 실전 경로 시험: 가짜 Supabase(REST) · 가짜 바이비트 · 가짜 텔레그램
Deno.env.set('SUPABASE_URL', 'http://sb.test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key-123');
const DB: Record<string, any[]> = { kv: [], live_key: [], notify: [], trades: [], app_secret: [], app_versions: [] };
let ADMIN_USERS: any[] = [];
let ADMIN_DOWN = false; // 사용자 목록 API 장애 흉내
const FAKE_COMMIT = 'c0ffee'.padEnd(40, '0');
const UID = 'u1';
const [C_A, C_B, C_C, BROKEN] = ['a', 'b', 'c', 'd'].map((x) => x.repeat(40));
const LOCALS = [C_A, C_B, C_C, BROKEN];
let PIN = C_A;
const TG: string[] = [];
let tgUpdates: any[] = [];
const TGCMD: string[][] = [];
const BB = { equity: 1000, pos: [] as any[], orders: [] as any[], tpsl: [] as any[], lev: [] as any[], closed: [] as any[], authFail: false, expiredAt: null as string | null };
const realFetch = globalThis.fetch;
const J = (v: any, st = 200) => new Response(v === null ? '' : JSON.stringify(v), { status: st, headers: { 'content-type': 'application/json' } });
function filt(rows: any[], q: URLSearchParams) {
  return rows.filter((r) => { for (const [k, v] of q) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue; const m = v.match(/^(eq|gte|lt|in)\.(.*)$/); if (!m) continue; const [, op, val] = m; const x = String(r[k]);
    if (op === 'eq' && x !== val) return false; if (op === 'gte' && Number(r[k]) < Number(val)) return false; if (op === 'lt' && Number(r[k]) >= Number(val)) return false; if (op === 'in' && !val.replace(/[()]/g, '').split(',').includes(x)) return false; } return true; });
}
const PK: Record<string, string[]> = { kv: ['user_id', 'key'], live_key: ['user_id'], notify: ['user_id'], trades: ['user_id', 'mode', 'sym', 'at'], app_versions: ['commit'], app_secret: ['key'] };
let bars: any[] = []; let t0 = Math.floor(Date.now() / 300e3) * 300e3 - 1000 * 300e3; let px = 60000;
for (let i = 0; i < 1000; i++) { const o = px; px = px * (1 - 0.0004 + Math.sin(i / 9) * 0.002); bars.push([String(t0 + i * 300e3), String(o), String(Math.max(o, px) * 1.001), String(Math.min(o, px) * 0.999), String(px), '10', '600000']); }
let NEWS_HITS = 0; let NEWS_FAIL = false;
const NEWS_XML = `<?xml version="1.0"?><rss><channel><title>뉴스</title>
<item><title>비트코인 4년 주기 유지…BTC 어디까지 하락? - BeInCrypto</title><link>https://news.google.com/rss/articles/AAA?oc=5</link><pubDate>${new Date(Date.now() - 2 * 3600e3).toUTCString()}</pubDate><source url="https://beincrypto.com">BeInCrypto</source></item>
<item><title>[시세] 비트코인 &quot;4만 1,949달러&quot; 지킬까 &amp; 롱 청산 - 코인리더스</title><link>https://news.google.com/rss/articles/BBB?oc=5</link><pubDate>${new Date(Date.now() - 4 * 3600e3).toUTCString()}</pubDate><source url="https://coinreaders.com">코인리더스</source></item>
<item><title><![CDATA[가장 최근 <b>기사</b>]]></title><link>https://news.google.com/rss/articles/CCC</link><pubDate>${new Date(Date.now() - 600e3).toUTCString()}</pubDate><source url="https://x.kr">엑스</source></item>
<item><title>나쁜 링크 기사</title><link>javascript:alert(1)</link><pubDate>${new Date().toUTCString()}</pubDate><source url="https://y.kr">와이</source></item>
</channel></rss>`;
globalThis.fetch = async (input: any, init: any = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = (init.method || 'GET').toUpperCase();
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'sb.test' && url.pathname.startsWith('/auth/v1/admin/users')) {
    const id = url.pathname.split('/')[5];
    if (method === 'DELETE') { ADMIN_USERS = ADMIN_USERS.filter((u) => u.id !== id); return J({}); }
    if (ADMIN_DOWN) return new Response('{"msg":"down"}', { status: 500 });
    const pg = Number(url.searchParams.get('page') || 1); const per = Number(url.searchParams.get('per_page') || 50);
    return J({ users: ADMIN_USERS.slice((pg - 1) * per, pg * per) });
  }
  if (url.host === 'data.jsdelivr.com') return J({ files: [{ name: '/js/app.js' }, { name: '/index.html' }, { name: '/server/core.ts' }, { name: '/tests/full.py' }, { name: '/icons/icon-192.png' }] });
  // 시험용 커밋들: 이 기기의 파일을 그대로(BROKEN은 analyze가 오류)
  const lc = url.host === 'cdn.jsdelivr.net' && url.pathname.match(/@([0-9a-f]{40})\/(.+)$/);
  if (lc && LOCALS.includes(lc[1])) {
    try {
      let t = Deno.readTextFileSync(new URL(`../../${lc[2]}`, import.meta.url));
      if (lc[1] === BROKEN && lc[2] === 'js/strategy.js') t = t.replace('export function analyze(bars, cfg = DEFAULTS.auto, htf = null) {', "export function analyze(bars, cfg = DEFAULTS.auto, htf = null) { throw new Error('boom');");
      return new Response(t);
    } catch { return new Response('nf', { status: 404 }); }
  }
  if (url.host === 'matkang.github.io' || url.host === 'raw.githubusercontent.com') return J({ commit: PIN });
  if (url.host === 'cdn.jsdelivr.net' && url.pathname.includes(FAKE_COMMIT)) return new Response(url.pathname.endsWith('app.js') ? "const VERSION = '9.9.9';" : 'x');
  if (url.host === 'sb.test') {
    const tbl = url.pathname.replace('/rest/v1/', '');
    const rows = DB[tbl];
    if (!rows) return J({ message: 'no table ' + tbl }, 404);
    if (method === 'GET') return J(filt(rows, url.searchParams));
    if (method === 'POST') { for (const b of (Array.isArray(body) ? body : [body])) { const i = rows.findIndex((r) => PK[tbl].every((k) => String(r[k]) === String(b[k]))); if (i >= 0) { if (url.searchParams.get('on_conflict') || (init.headers?.Prefer || '').includes('merge')) rows[i] = { ...rows[i], ...b }; else return J({ message: 'dup' }, 409); } else rows.push({ ...b }); } return J(null, 201); }
    if (method === 'PATCH') { const hit = filt(rows, url.searchParams); hit.forEach((r) => Object.assign(r, body)); return J(hit); }
    if (method === 'DELETE') { const hit = new Set(filt(rows, url.searchParams)); DB[tbl] = rows.filter((r) => !hit.has(r)); return J(null, 204); }
  }
  if (url.host === 'news.google.com') { NEWS_HITS += 1; if (NEWS_FAIL) return new Response('no', { status: 503 }); return new Response(NEWS_XML, { headers: { 'content-type': 'application/rss+xml' } }); }
  if (url.host === 'api.telegram.org') {
    if (url.pathname.endsWith('/sendMessage')) { TG.push(body.text); return J({ ok: true, result: {} }); }
    if (url.pathname.endsWith('/setMyCommands')) { TGCMD.push(body.commands.map((c: any) => c.command)); return J({ ok: true, result: true }); }
    if (url.pathname.endsWith('/getUpdates')) { const off = body.offset; const r = off === -1 ? tgUpdates.slice(-1) : tgUpdates.filter((u) => u.update_id >= off); return J({ ok: true, result: r }); }
    return J({ ok: true, result: { username: 'testbot' } });
  }
  if (url.host === 'api.alternative.me') return J({ data: [{ value: '70', value_classification: 'Greed' }] });
  if (url.host === 'api.bybit.com') {
    const p = url.pathname; const ok = (r: any) => J({ retCode: 0, retMsg: 'OK', result: r, time: Date.now() });
    const last = Number(bars[bars.length - 1][4]);
    if (p === '/v5/market/time') return ok({ timeSecond: String(Math.floor(Date.now() / 1000)), timeNano: String(Date.now() * 1e6) });
    if (p === '/v5/market/kline') { const lim = Number(url.searchParams.get('limit') || 200); const iv = url.searchParams.get('interval'); const mul = iv === '1' ? 0.2 : iv === '5' ? 1 : iv === '15' ? 3 : iv === '60' ? 12 : 1; return ok({ list: bars.slice(-lim).map((b) => [String(Number(b[0])), ...b.slice(1)]).reverse() }); }
    if (p === '/v5/market/tickers') { const s = url.searchParams.get('symbol'); const k = s === 'BTCUSDT' ? 1 : 0.02; return ok({ list: [{ symbol: s, lastPrice: String(last * k), markPrice: String(last * k), price24hPcnt: '-0.02', fundingRate: '0.0001', turnover24h: '1e9', highPrice24h: String(last * k * 1.02), lowPrice24h: String(last * k * 0.98), openInterestValue: '1e9' }] }); }
    if (p === '/v5/market/instruments-info') return ok({ list: [{ symbol: url.searchParams.get('symbol'), priceFilter: { tickSize: '0.1' }, lotSizeFilter: { qtyStep: '0.001', minOrderQty: '0.001', minNotionalValue: '5' }, leverageFilter: { maxLeverage: '100' } }] });
    if (p === '/v5/market/open-interest') return ok({ list: Array.from({ length: 25 }, (_, i) => ({ openInterest: String(60000 - i * 300), timestamp: String(i) })) });
    if (p === '/v5/market/account-ratio') return ok({ list: [{ buyRatio: '0.72', sellRatio: '0.28', timestamp: '1' }] });
    if (BB.authFail && p !== '/v5/market/time' && !p.startsWith('/v5/market/')) return J({ retCode: 33004, retMsg: 'Your api key has expired.', result: {} });
    if (p === '/v5/user/query-api') return ok({ readOnly: 0, permissions: { ContractTrade: ['Order', 'Position'], Wallet: ['AccountTransfer'] }, ips: ['*'], expiredAt: BB.expiredAt || '2027-03-01T00:00:00Z' });
    if (p === '/v5/account/wallet-balance') return ok({ list: [{ totalEquity: String(BB.equity), totalAvailableBalance: String(BB.equity * 0.9), coin: [{ coin: 'USDT', walletBalance: String(BB.equity), unrealisedPnl: '0' }] }] });
    if (p === '/v5/position/list') return ok({ list: BB.pos });
    if (p === '/v5/position/set-leverage') { BB.lev.push(body); return ok({}); }
    if (p === '/v5/order/create') { BB.orders.push(body); if (!body.reduceOnly) { const ex = BB.pos.find((x) => x.symbol === body.symbol); const lv = (BB.lev.filter((l) => l.symbol === body.symbol).pop() || {}).buyLeverage || '10'; const k = body.symbol === 'BTCUSDT' ? 1 : 0.02; const size = Number(body.qty) + (ex ? Number(ex.size) : 0); const pos = { symbol: body.symbol, side: body.side, size: String(size), avgPrice: String(last * k), leverage: lv, markPrice: String(last * k), liqPrice: '0', takeProfit: body.takeProfit || (ex && ex.takeProfit) || '', stopLoss: body.stopLoss || (ex && ex.stopLoss) || '', unrealisedPnl: '0', positionIM: String(size * last * k / Number(lv)), positionValue: String(size * last * k), positionIdx: 0, createdTime: ex ? ex.createdTime : String(Date.now()) }; BB.pos = [...BB.pos.filter((x) => x.symbol !== body.symbol), pos]; } return ok({ orderId: '1' }); }
    if (p === '/v5/position/trading-stop') { BB.tpsl.push(body); const x = BB.pos.find((q) => q.symbol === body.symbol); if (x) { if (body.takeProfit) x.takeProfit = body.takeProfit; if (body.stopLoss) x.stopLoss = body.stopLoss; } return ok({}); }
    if (p === '/v5/position/closed-pnl') return ok({ list: BB.closed });
    return J({ retCode: 10001, retMsg: 'unknown ' + p, result: {} });
  }
  return realFetch(input, init);
};
const core = await import('../../server/core.ts');
const live = await import('../../server/live.ts');
// 이 기기의 앱 코드(아직 안 올린 것)로 모듈 묶음 만들기
const ORDER = ['ind', 'store', 'strategy', 'bybit', 'state', 'paper', 'analysis', 'engine'];
const reg: any = {};
for (const n of ORDER) reg[n] = Object.freeze(core.toFactory(Deno.readTextFileSync(new URL(`../../js/${n}.js`, import.meta.url)))((f: string) => reg[f]));
const M = { commit: 'local', store: reg.store, state: reg.state, strategy: reg.strategy, bybit: reg.bybit, paper: reg.paper, engine: reg.engine, analysis: reg.analysis, market: reg.bybit.createMarket('live') };
let pass = 0; let fail = 0;
const ok = (name: string, cond: any, d = '') => { if (cond) pass++; else fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (d ? '  — ' + d : '')); };
const kv = (k: string) => (DB.kv.find((r) => r.user_id === UID && r.key === k) || {}).value;
const setKv = (k: string, v: any) => { const r = DB.kv.find((x) => x.user_id === UID && x.key === k); if (r) { r.value = v; r.rev += 1; } else DB.kv.push({ user_id: UID, key: k, value: v, rev: 1 }); };
// index.ts의 makeCtx와 같은 것(시험용 복사)
const makeCtx = (S: any, MM: any) => {
  const closedOnly = (b: any[], ms: number) => b.filter((x) => x.t + ms <= Date.now());
  const TF: any = { 1: 60e3, 5: 300e3, 15: 900e3, 60: 3600e3 };
  const cfg = S.settings.auto;
  const prep = async (sym: string) => { const b5 = closedOnly(await MM.market.klines(sym, '5', 400), 300e3); S.bars[sym] = b5; S.analysis[sym] = MM.strategy.analyze(b5, cfg); };
  const barsFor = async (sym: string, tf: string) => closedOnly(await MM.market.klines(sym, tf, 400), TF[tf]);
  const meetingFor = async (sym: string) => { const [b15, b60] = await Promise.all([barsFor(sym, '15'), barsFor(sym, '60')]); const m = MM.analysis.meeting(sym, { b5: S.bars[sym], b15, b60, oi: null, ratio: null, fng: null, ticker: S.tickers[sym] || {} }, cfg); if (m) await MM.state.saveMeet(m); return m; };
  const officePlan = (m: any) => { const px = (S.tickers[m.sym] || {}).last || m.plan.entry; const slPct = Math.abs(m.plan.sl / m.plan.entry - 1); const tpPct = Math.abs(m.plan.tp / m.plan.entry - 1); const dir = m.final === 'long' ? 1 : -1; return { px, sl: px * (1 - dir * slPct), tp: px * (1 + dir * tpPct), moved: ((px / m.plan.entry) - 1) * 100 * dir, slPct: slPct * 100 }; };
  return { prep, barsFor, meetingFor, officePlan };
};

// ① 암호화: 원문이 표에 없고, 다시 풀면 같음
await live.putLiveKey(UID, 'TESTKEY1234567', 'abcdefghijklmnopqrstuvwxyz0123');
const row = DB.live_key[0];
ok('L1 서버 보관: 표에 원문 없음', row && !JSON.stringify(row).includes('abcdefghijklmnop') && row.hint === 'TEST••••567');
const back = await core.openServer(row);
ok('L2 서버만 풀 수 있음(원래 값)', back.secret === 'abcdefghijklmnopqrstuvwxyz0123');
// ② 안전장치
const S0 = { tickers: { BTCUSDT: { last: 60000 }, PEPEUSDT: { last: 1 } }, wallet: { equity: 1000 }, positions: [] };
const raw = { marketOrder: async (o: any) => ({ placed: o }), setLeverage: async (s: string, l: number) => ({ s, l }) };
const g = live.guardClient(raw, S0);
let e1 = ''; try { await g.marketOrder({ symbol: 'PEPEUSDT', side: 'Buy', qty: 1 }); } catch (e) { e1 = e.message; }
ok('L3 허용 안 된 코인 주문 거부', /허용 안 된 코인/.test(e1), e1);
const lv = await g.setLeverage('BTCUSDT', 100);
ok('L4 레버리지 100배 요청 → 25배로 낮춤(기본)', lv.l === 25);
let e2 = ''; try { await g.marketOrder({ symbol: 'BTCUSDT', side: 'Buy', qty: 0.3 }); } catch (e) { e2 = e.message; }
ok('L5 한 번 증거금 잔고 50% 넘으면 거부(0.3BTC/25배=720 > 500)', /50%/.test(e2), e2);
const okOrder = await g.marketOrder({ symbol: 'BTCUSDT', side: 'Buy', qty: 0.1 });
ok('L6 범위 안 주문은 통과(0.1BTC/25배=240)', okOrder.placed);
const closeOrder = await g.marketOrder({ symbol: 'BTCUSDT', side: 'Sell', qty: 5, reduceOnly: true });
ok('L7 닫는 주문은 크기 제한 없음', closeOrder.placed);
// ③ 서버가 실전 오토 돌림
DB.notify.push({ user_id: UID, tg_token: '1:x', tg_chat: '99', bot: 'b', opts: {}, sent: [], last_run: null, tg_offset: null });
setKv('settings', { auto: { source: 'both', tf: '5', officeTf: '1', follow: 'off', symbols: ['BTCUSDT'], lev: 20, firstPct: 10, maxTrades: 10, hours: 12, addMax: 2, addGapMin: 1 } });
setKv('run', { on: true, startedAt: Date.now() - 60e3, until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
setKv('logs', []);
let r = await live.processLive(UID, M, makeCtx);
ok('L8 첫 처리: 실전 오토 판단 실행', r && r.auto, JSON.stringify(r));
const run1 = kv('run');
const opened = BB.orders.filter((o) => !o.reduceOnly);
console.log('   주문', BB.orders.length, '회의', JSON.stringify((kv('meets') || {}).BTCUSDT ? kv('meets').BTCUSDT.final : null), '로그', (kv('logs') || []).slice(0, 3).map((l: any) => l.text));
ok('L9 판정이 숏/롱이면 실전 주문(익절·손절 같이), 관망이면 주문 없음', opened.length ? (opened[0].takeProfit && opened[0].stopLoss && run1.trades.BTCUSDT) : !(run1.trades || {}).BTCUSDT);
ok('L10 다음 처리용 실전 포지션 기억(livepos)', kv('livepos') !== undefined && kv('liveguard') && kv('liveguard').start === 1000);
// ④ 진입·종료 텔레그램(서버가 알아챔)
TG.length = 0;
const lastPx = Number(bars[bars.length - 1][4]);
BB.pos = [{ symbol: 'ETHUSDT', side: 'Sell', size: '1', avgPrice: '3000', leverage: '10', markPrice: '3000', liqPrice: '3300', takeProfit: '2900', stopLoss: '3100', unrealisedPnl: '0', positionIM: '300', positionValue: '3000', positionIdx: 0, createdTime: String(Date.now() - 5000) }];
setKv('run', { ...kv('run'), on: false });
await live.processLive(UID, M, makeCtx);
ok('L11 실전 진입을 텔레그램으로([실전])', TG.some((t) => t.startsWith('🔔 [실전] ETH 숏 진입')), JSON.stringify(TG));
TG.length = 0;
BB.closed = [{ symbol: 'ETHUSDT', side: 'Buy', qty: '1', avgEntryPrice: '3000', avgExitPrice: '2900', closedPnl: '100', leverage: '10', updatedTime: String(Date.now()) }];
BB.pos = [];
await live.processLive(UID, M, makeCtx);
ok('L12 실전 익절을 텔레그램으로(익절·손익)', TG.some((t) => t.includes('[실전] ETH 숏 포지션이 닫혔어요 · 익절 · 손익 +100.00')), JSON.stringify(TG));
ok('L13 끝난 실전 거래를 서버 기록에', DB.trades.some((t) => t.mode === 'live' && t.sym === 'ETHUSDT' && t.pnl === 100));
TG.length = 0; await live.processLive(UID, M, makeCtx);
ok('L14 같은 알림은 다시 안 보냄', TG.length === 0, JSON.stringify(TG));
// ④-2 종료 기록이 늦게 오면 예전 기록을 쓰지 않고 기다렸다가 새 기록으로
BB.pos = [{ symbol: 'XRPUSDT', side: 'Sell', size: '100', avgPrice: '0.85', leverage: '30', markPrice: '0.85', liqPrice: '1.1', takeProfit: '0.81', stopLoss: '0.87', unrealisedPnl: '0', positionIM: '2.8', positionValue: '85', positionIdx: 0, createdTime: '1758373362351' }];
await live.processLive(UID, M, makeCtx); TG.length = 0;
BB.closed = [{ symbol: 'XRPUSDT', side: 'Buy', qty: '50', avgEntryPrice: '0.86', avgExitPrice: '0.85', closedPnl: '1.05', leverage: '25', updatedTime: String(Date.now() - 3 * 3600e3) }];
BB.pos = [];
await live.processLive(UID, M, makeCtx);
ok('L14b 예전 종료 기록(3시간 전)으로는 알리지 않고 기다림', TG.length === 0 && kv('livepos').XRPUSDT && kv('livepos').XRPUSDT.gone === 1, JSON.stringify(TG));
BB.closed = [{ symbol: 'XRPUSDT', side: 'Buy', qty: '100', avgEntryPrice: '0.85', avgExitPrice: '0.81', closedPnl: '4', leverage: '30', updatedTime: String(Date.now()) }, ...BB.closed];
await live.processLive(UID, M, makeCtx);
ok('L14c 새 종료 기록이 오면 그걸로 알림(+4.00 익절)', TG.some((t) => t.includes('XRP 숏 포지션이 닫혔어요 · 익절 · 손익 +4.00')) && !kv('livepos').XRPUSDT, JSON.stringify(TG));
// ④-3 15초 감시(watchLive) 단독: 진입 → 일부 종료(예전 기록 무시) → 추가 진입
{
  const cl = await live.liveClient(UID, M);
  BB.pos = [{ symbol: 'SOLUSDT', side: 'Sell', size: '1', avgPrice: '70', leverage: '25', markPrice: '70', liqPrice: '150', takeProfit: '65', stopLoss: '72', unrealisedPnl: '0', positionIM: '2.8', positionValue: '70', positionIdx: 0, createdTime: '1758373362839' }];
  setKv('tags', [...(kv('tags') || []), { sym: 'SOLUSDT', at: Date.now() - 2000, src: 'office' }]);
  TG.length = 0; let w = await live.watchLive(UID, M, cl);
  ok('L14d 감시만으로 실전 진입 알림 · 예전 createdTime이어도 회의로 구분', TG.some((t) => t.startsWith('🔔 [실전] SOL 숏 진입') && t.includes('회의')), JSON.stringify(TG) + JSON.stringify(w));
  TG.length = 0; w = await live.watchLive(UID, M, cl);
  ok('L14e 변화 없으면 알림 없음', TG.length === 0, JSON.stringify(w));
  BB.closed = [{ symbol: 'SOLUSDT', side: 'Buy', qty: '0.3', avgEntryPrice: '71', avgExitPrice: '70', closedPnl: '0.3', leverage: '25', updatedTime: String(Date.now() - 3600e3) }];
  BB.pos[0].size = '0.5';
  TG.length = 0; await live.watchLive(UID, M, cl);
  ok('L14f 일부 종료: 예전 기록(+0.30)은 안 씀', TG.some((t) => t.includes('SOL 숏 일부가 닫혔어요(1→0.5)')) && !TG.some((t) => t.includes('+0.30')), JSON.stringify(TG));
  BB.pos[0].size = '0.8';
  TG.length = 0; await live.watchLive(UID, M, cl);
  ok('L14g 추가 진입 알림(0.5→0.8) · 꼬리표 없으면 수동', TG.some((t) => t.startsWith('➕ [실전] SOL 숏 추가 진입(0.5→0.8)') && t.includes('수동')), JSON.stringify(TG));
  BB.pos = []; BB.closed = [];
  await live.watchLive(UID, M, cl);
}
// ⑤ 하루 손실 50%
setKv('run', { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
BB.equity = 480; BB.closed = []; TG.length = 0;
r = await live.processLive(UID, M, makeCtx);
ok('L15a 출금으로 잔고만 줄면(매매 손실 없음) 멈추지 않음', r.stopped !== 'dayloss' && kv('run').on === true && !TG.some((t) => t.includes('하루 손실 한도')), JSON.stringify(r) + JSON.stringify(TG));
BB.closed = [{ symbol: 'ETHUSDT', side: 'Buy', qty: '1', avgEntryPrice: '3000', avgExitPrice: '3500', closedPnl: '-520', leverage: '10', updatedTime: String(Date.now() + 1000) }];
TG.length = 0; const nOrd = BB.orders.length;
r = await live.processLive(UID, M, makeCtx);
ok('L15 오늘 매매 손실이 시작 잔고의 50% 넘으면 오토 멈춤 + 알림, 주문 없음', r.stopped === 'dayloss' && kv('run').on === false && TG.some((t) => t.includes('하루 손실 한도') && t.includes('-520')) && BB.orders.length === nOrd, JSON.stringify(r) + JSON.stringify(TG));
// 하루 손실 한도를 직접 정함(20%) → 250 손실이면 멈춤(50%였으면 안 멈춤)
setKv('settings', { auto: { dayLossPct: 20 } });
setKv('run', { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
BB.equity = 1000; BB.closed = [{ symbol: 'ETHUSDT', side: 'Buy', qty: '1', avgEntryPrice: '3000', avgExitPrice: '3250', closedPnl: '-250', leverage: '10', updatedTime: String(Date.now() + 1000) }];
TG.length = 0;
r = await live.processLive(UID, M, makeCtx);
ok('L15b 하루 손실 한도 20%로 정하면 -250(25%)에서 멈춤 + 20% 알림', r.stopped === 'dayloss' && kv('run').on === false && TG.some((t) => t.includes('하루 손실 한도 20%')), JSON.stringify(r) + JSON.stringify(TG));
setKv('settings', { auto: { dayLossPct: 90 } });
setKv('run', { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
BB.closed = [{ symbol: 'ETHUSDT', side: 'Buy', qty: '1', avgEntryPrice: '3000', avgExitPrice: '3510', closedPnl: '-510', leverage: '10', updatedTime: String(Date.now() + 1000) }];
TG.length = 0;
r = await live.processLive(UID, M, makeCtx);
ok('L15c 90%로 적어도 서버 상한 50%에서 멈춤', r.stopped === 'dayloss' && TG.some((t) => t.includes('하루 손실 한도 50%')), JSON.stringify(r) + JSON.stringify(TG));
setKv('settings', {});
BB.equity = 1000; BB.closed = [];
// ⑥ 텔레그램 /stop
setKv('run', { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
tgUpdates = [{ update_id: 10, message: { chat: { id: 99 }, text: 'old' } }];
await live.tgCommands(UID, M);
ok('L16 처음엔 예전 메시지 무시(위치만 기억)', DB.notify[0].tg_offset === 10 && kv('run').on === true);
tgUpdates = [{ update_id: 11, message: { chat: { id: 12345 }, text: '/stop' } }, { update_id: 12, message: { chat: { id: 99 }, text: '/stop' } }];
TG.length = 0;
await live.tgCommands(UID, M);
ok('L17 다른 사람의 /stop은 무시, 내 /stop → 오토 멈춤 + 서버 키 사용 중지', kv('run').on === false && DB.live_key[0].enabled === false && kv('livesrv').paused === true && TG.some((t) => t.startsWith('⏹ 오토를 멈췄어요')), JSON.stringify(TG));
const nOrd2 = BB.orders.length;
r = await live.processLive(UID, M, makeCtx);
ok('L18 멈춘 뒤엔 서버가 키를 안 씀', r === null && BB.orders.length === nOrd2);
tgUpdates = [{ update_id: 13, message: { chat: { id: 99 }, text: '/status' } }]; TG.length = 0;
await live.tgCommands(UID, M);
ok('L19 /status 응답', TG.some((t) => t.startsWith('📋 오토')), JSON.stringify(TG));
// ⑥-1 텔레그램 /pause · /resume(일시정지: hold 칸만 바꿈)
tgUpdates = [{ update_id: 14, message: { chat: { id: 99 }, text: '/pause' } }]; TG.length = 0;
await live.tgCommands(UID, M);
ok('L19a 오토 꺼져 있으면 /pause → "돌고 있는 오토가 없어요"', TG.some((t) => t.startsWith('돌고 있는 오토가 없어요')) && !kv('run').hold, JSON.stringify(TG));
const tr0 = { BTCUSDT: { side: 'long', stage: 2, openedAt: 5 } };
setKv('run', { on: true, startedAt: 777, until: 0, maxTrades: 10, symbols: ['BTCUSDT'], count: 3, env: 'live', runner: 'server', trades: tr0 });
tgUpdates = [{ update_id: 15, message: { chat: { id: 12345 }, text: '/pause' } }, { update_id: 16, message: { chat: { id: 99 }, text: '/pause' } }]; TG.length = 0;
await live.tgCommands(UID, M);
let rh = kv('run');
ok('L19b 다른 사람 /pause 무시 · 내 /pause → hold 켬 · 오토·포지션 기록 그대로 · 기록 · 답장', rh.hold === true && rh.on === true && rh.startedAt === 777 && rh.count === 3 && JSON.stringify(rh.trades) === JSON.stringify(tr0) && TG.length === 1 && TG[0].startsWith('⏸ [실전] 오토 일시정지') && (kv('logs') || [])[0].text.startsWith('오토 일시정지(텔레그램)'), JSON.stringify(TG));
tgUpdates = [{ update_id: 17, message: { chat: { id: 99 }, text: '/pause' } }, { update_id: 18, message: { chat: { id: 99 }, text: '/status' } }]; TG.length = 0;
await live.tgCommands(UID, M);
ok('L19c 또 /pause → "이미 일시정지 중" · /status에 일시정지 표시', TG[0].includes('이미 일시정지 중') && TG[1].includes('일시정지(새 진입만 멈춤)'), JSON.stringify(TG));
tgUpdates = [{ update_id: 19, message: { chat: { id: 99 }, text: '/resume' } }]; TG.length = 0;
await live.tgCommands(UID, M);
rh = kv('run');
ok('L19d /resume → hold 끔 · 오토 그대로 · 답장', rh.hold === false && rh.on === true && rh.startedAt === 777 && JSON.stringify(rh.trades) === JSON.stringify(tr0) && TG[0].startsWith('▶ [실전] 오토 일시정지 풀림'), JSON.stringify(TG));
tgUpdates = [{ update_id: 23, message: { chat: { id: 99 }, text: '/일시정지' } }, { update_id: 24, message: { chat: { id: 99 }, text: '/재개' } }, { update_id: 25, message: { chat: { id: 99 }, text: '/help' } }]; TG.length = 0;
await live.tgCommands(UID, M);
ok('L19e 한글 /일시정지 · /재개도 됨 · /help에 /pause·/resume 안내', TG[0].startsWith('⏸') && TG[1].startsWith('▶') && kv('run').hold === false && TG[2].includes('/pause') && TG[2].includes('/resume'), JSON.stringify(TG));
// 명령어 목록: 새 버전이면 한 번 먼저 보냄 + 봇 메뉴 등록 · 두 번째엔 안 보냄 · /help는 같은 목록 · 관리자만 /admin
{
  DB.notify.push({ user_id: 'mn', tg_token: 'tok', tg_chat: 'chat', sent: ['open|x'], tg_offset: 40 });
  tgUpdates = []; TG.length = 0; TGCMD.length = 0;
  await live.tgCommands('mn', M);
  const nm = DB.notify.find((r: any) => r.user_id === 'mn');
  ok('M1 명령어 목록을 한 번 보냄(모든 명령어) + 봇 메뉴 등록 · 다른 알림 기록은 그대로', TG.length === 1 && ['/pause', '/일시정지', '/resume', '/재개', '/stop', '/status', '/help'].every((c) => TG[0].includes(c)) && !TG[0].includes('/admin') && TGCMD.length === 1 && TGCMD[0].join(',') === 'pause,resume,stop,status,help' && nm.sent.includes(`menu|${live.MENU_V}`) && nm.sent.includes('open|x'), JSON.stringify([TG, TGCMD, nm.sent]));
  TG.length = 0;
  await live.tgCommands('mn', M);
  ok('M2 두 번째 처리 땐 다시 안 보냄', TG.length === 0, JSON.stringify(TG));
  tgUpdates = [{ update_id: 41, message: { chat: { id: 'chat' }, text: '/help' } }];
  await live.tgCommands('mn', M, { admin: async () => 'adm' });
  ok('M3 /help = 같은 명령어 목록 · 관리자는 /admin도', TG.length === 1 && TG[0].startsWith('📋 Coin Desk 텔레그램 명령어') && TG[0].includes('/admin') && TG[0].includes('/pause'), JSON.stringify(TG));
  DB.notify.find((r: any) => r.user_id === 'mn').sent = ['menu|0.0.0']; TG.length = 0; tgUpdates = [];
  await live.tgCommands('mn', M, { admin: async () => 'adm' });
  ok('M4 명령어 버전이 바뀌면 새 목록 다시 한 번(관리자 메뉴에 admin)', TG.length === 1 && TGCMD[TGCMD.length - 1].includes('admin') && DB.notify.find((r: any) => r.user_id === 'mn').sent.join() === `menu|${live.MENU_V}`, JSON.stringify([TG, DB.notify.find((r: any) => r.user_id === 'mn').sent]));
}
setKv('run', { on: false, startedAt: 777, until: 0, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
// ⑦-1 키 만료 미리 알림 · 키가 계속 거절되면 서버 실전 멈춤 · /admin
await live.setLiveEnabled(UID, true);
setKv('run', { on: false, startedAt: 1, until: 0, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
BB.expiredAt = new Date(Date.now() + 3 * 86400e3).toISOString(); setKv('keyinfo', {}); TG.length = 0;
await live.processLive(UID, M, makeCtx);
await live.processLive(UID, M, makeCtx);
const ki = kv('keyinfo') || {};
ok('K1 키 만료 7일 안 → 텔레그램 하루 한 번만 · 만료일 기억', TG.filter((t) => t.startsWith('⏰ [실전]') && t.includes('3일 뒤')).length === 1 && Math.abs(ki.expires - Date.parse(BB.expiredAt)) < 1000, JSON.stringify(TG) + JSON.stringify(ki));
BB.expiredAt = null;
setKv('run', { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });
BB.authFail = true; TG.length = 0;
const a1 = await live.processLive(UID, M, makeCtx);
const a2 = await live.processLive(UID, M, makeCtx);
ok('K2 키 거절 1~2번은 잠깐 오류로 봄(멈추지 않음)', a1.error === 'auth' && a2.fail === 2 && DB.live_key[0].enabled === true && kv('run').on === true && !TG.length, JSON.stringify([a1, a2]));
await live.processLive(UID, M, makeCtx);
ok('K3 3번 연속 거절 → 서버 실전 멈춤 · 오토 끔 · 앱 표시 · 텔레그램', DB.live_key[0].enabled === false && kv('run').on === false && /만료됐거나 지워졌어요/.test(kv('livesrv').err || '') && TG.some((t) => t.startsWith('🔑 [실전]')), JSON.stringify(TG));
BB.authFail = false;
await live.setLiveEnabled(UID, true);
const a4 = await live.processLive(UID, M, makeCtx);
ok('K4 키가 다시 되면 실패 횟수 0', a4 && !a4.error && !(kv('keyinfo') || {}).fail, JSON.stringify(a4));
tgUpdates = [{ update_id: 30, message: { chat: { id: 99 }, text: '/admin' } }]; TG.length = 0;
await live.tgCommands(UID, M);
ok('K5 관리자 아니면 /admin 무시', !TG.length, JSON.stringify(TG));
tgUpdates = [{ update_id: 31, message: { chat: { id: 99 }, text: '/admin' } }, { update_id: 32, message: { chat: { id: 99 }, text: '/help' } }]; TG.length = 0;
await live.tgCommands(UID, M, { admin: async () => '🛠 [관리자] 보고' });
ok('K6 관리자 /admin → 보고 · /help에 /admin 안내', TG[0] === '🛠 [관리자] 보고' && TG[1].includes('/admin'), JSON.stringify(TG));
await live.setLiveEnabled(UID, false);

// ⑦ 기기가 그사이 끈 경우: 서버가 다시 켜지 않음
await live.setLiveEnabled(UID, true);
setKv('run', { on: true, startedAt: 111, until: Date.now() + 3600e3, maxTrades: 10, symbols: ['BTCUSDT'], count: 0, env: 'live', runner: 'server', trades: {} });

// ⑧ 자리(인원 상한): 가입 순서로 앞의 N명(이메일 확인된 계정)만 · 관리자 = 맨 처음 계정
const day = (d: number) => new Date(Date.UTC(2026, 0, d)).toISOString();
ADMIN_USERS = [
  { id: 'c', created_at: day(3), email_confirmed_at: day(3) },
  { id: 'owner', created_at: day(1), email_confirmed_at: day(1) },
  { id: 'nope', created_at: day(2), email_confirmed_at: null }, // 이메일 확인 안 된 가입 — 자리 차지 안 함
  { id: 'b', created_at: day(2), email_confirmed_at: day(2) },
];
DB.app_secret.push({ key: 'max_users', value: '2' });
let st = await core.seats(true);
ok('L20 자리: 가입 순서 앞 2명 · 확인 안 된 계정 제외 · 관리자 = 처음 계정', st.cap === 2 && st.ids.join() === 'owner,b' && st.owner === 'owner' && st.total === 3, JSON.stringify(st));
ok('L21 자리 밖 사람은 거부, 안의 사람은 허용', (await core.hasSeat('b')) && !(await core.hasSeat('c')));
DB.app_secret = DB.app_secret.filter((r) => r.key !== 'max_users');
ok('L22 상한 값이 없으면 20명', (await core.seats(true)).cap === 20 && (await core.hasSeat('c')));
ADMIN_USERS = Array.from({ length: 450 }, (_, i) => ({ id: 'u' + i, created_at: new Date(1e12 + i * 1000).toISOString(), email_confirmed_at: 'x' }));
ok('L23 사용자 목록은 여러 쪽(200명씩)을 다 읽음', (await core.adminUsers()).length === 450);
// 목록 API가 잠깐 죽어도: 아는 목록이 있으면 그대로, 없으면 모두 허용(실전 감시·매매가 멈추면 안 됨)
ADMIN_USERS = [{ id: 'owner', created_at: day(1), email_confirmed_at: day(1) }];
await core.seats(true);
ADMIN_DOWN = true;
let sd = await core.seats(true);
ok('L23b 목록 장애 → 마지막 목록 유지(관리자 자리 그대로)', sd.ids && sd.ids.join() === 'owner' && !!sd.err && (await core.hasSeat('owner')), JSON.stringify(sd));
core.forgetSeats();
sd = await core.seats(true);
ok('L23c 목록 장애 + 아는 목록 없음 → 모두 허용', sd.ids === null && (await core.hasSeat('owner')) && (await core.hasSeat('누구든')), JSON.stringify(sd));
ADMIN_DOWN = false;
ok('L23d 장애가 풀리면 다시 제대로 셈', (await core.seats(true)).ids.join() === 'owner' && !(await core.hasSeat('누구든')));
// ⑨ 버전별 백업: 글자 파일만(테스트·그림 빼고) 한 번만
let r9 = await core.backupVersion(FAKE_COMMIT);
const row9 = DB.app_versions[0] || {};
ok('L24 버전 백업: 앱·서버 파일 보관 · 테스트·그림 제외 · 버전 번호', /saved 9\.9\.9/.test(r9) && row9.version === '9.9.9' && Object.keys(row9.files || {}).sort().join() === 'index.html,js/app.js,server/core.ts', `${r9} ${JSON.stringify(Object.keys(row9.files || {}))}`);
r9 = await core.backupVersion(FAKE_COMMIT);
ok('L25 같은 버전은 다시 안 올림', r9 === 'known' && DB.app_versions.length === 1, r9);
// ⑩ 새 버전 안전장치: 시험 계산 · 자동 되돌림
let MM = await core.mods();
ok('V1 server.json 커밋의 앱 코드를 받아 씀(시험 계산 통과)', MM.commit === C_A && MM.how === 'remote', MM.commit + ' ' + core.modsErr);
let bad = ''; try { await core.loadCommit(BROKEN); } catch (e) { bad = String(e.message); }
ok('V2 계산 중 오류 나는 코드는 아예 안 씀', /시험 계산 실패: boom/.test(bad), bad);
for (let i = 0; i < 5; i++) await core.tickHealth(true, false, '');
ok('V3 1분 처리 5번 성공 → 잘 도는 버전으로 기억', (DB.app_secret.find((r) => r.key === 'good_commit') || {}).value === C_A);
PIN = C_B; core.recheckSoon(); MM = await core.mods();
ok('V4 새 커밋으로 바꿈', MM.commit === C_B);
let rb = null;
for (let i = 0; i < 4; i++) rb = await core.tickHealth(false, true, 'TypeError: x is not a function');
ok('V5 모두 오류 4번까지는 그대로', rb === null && (await core.mods()).commit === C_B);
rb = await core.tickHealth(false, true, 'TypeError: x is not a function');
MM = await core.mods();
ok('V6 5번 연속 모두 오류 → 잘 돌던 버전으로 되돌림 · 되돌린 커밋 기록', rb && rb.bad === C_B && rb.to === C_A && MM.commit === C_A && (DB.app_secret.find((r) => r.key === 'bad_commit') || {}).value === C_B, JSON.stringify(rb));
core.recheckSoon(); MM = await core.mods();
ok('V7 server.json이 그대로(되돌린 커밋)면 다시 안 감', MM.commit === C_A);
for (let i = 0; i < 7; i++) rb = await core.tickHealth(false, true, 'Bybit 장애');
ok('V8 잘 돌던 버전에서 오류(바이비트 장애 등)는 되돌리지 않음', rb === null && (await core.mods()).commit === C_A);
PIN = C_C; core.recheckSoon(); MM = await core.mods();
ok('V9 고친 새 커밋을 올리면 다시 따라감', MM.commit === C_C);
// ⑪ 손실 브레이크 텔레그램: 새 브레이크마다 한 번
DB.notify = DB.notify || [];
DB.notify.push({ user_id: 'bk', tg_token: 'tok', tg_chat: 'chat', sent: [] });
const tg0 = TG.length;
const runK = { on: true, env: 'live', pauseUntil: Date.now() + 2 * 3600e3 };
await core.brakeAlert('bk', await core.getNotify('bk'), runK, [{ text: '손실 브레이크 — 연달아 3번 손실이라 2시간 동안(한국 시간 14:26까지) 새 진입을 쉬어요' }]);
ok('BK1 브레이크 걸리면 텔레그램(실전 표시·연속 손실 수·풀기 안내)', TG.length === tg0 + 1 && /^⏸ \[실전\] 손실 브레이크 — 연달아 3번 손실이라 한국 시간 \d\d:\d\d까지/.test(TG[TG.length - 1]) && /손실 브레이크 풀기/.test(TG[TG.length - 1]), String(TG[TG.length - 1]));
await core.brakeAlert('bk', await core.getNotify('bk'), runK, []);
ok('BK2 같은 브레이크는 한 번만', TG.length === tg0 + 1, String(TG.length - tg0));
await core.brakeAlert('bk', await core.getNotify('bk'), { ...runK, pauseUntil: Date.now() - 1000 }, []);
await core.brakeAlert('bk', await core.getNotify('bk'), { ...runK, on: false, pauseUntil: Date.now() + 5e6 }, []);
ok('BK3 끝난 브레이크·꺼진 오토는 안 보냄', TG.length === tg0 + 1);
await core.brakeAlert('bk', await core.getNotify('bk'), { ...runK, env: 'paper', pauseUntil: runK.pauseUntil + 5e6 }, []);
ok('BK4 새로 걸린 브레이크는 다시 알림(모의 표시)', TG.length === tg0 + 2 && /^⏸ \[모의\] 손실 브레이크 — 연달아 손실이 나서/.test(TG[TG.length - 1]), String(TG[TG.length - 1]));
// ⑫ 뉴스(회의 분석 근거): 구글 뉴스 RSS → 제목·출처·링크·시각, 10분 보관, 못 받으면 마지막 것
{
  const r1 = await core.news('BTCUSDT');
  const it = r1.items as any[];
  ok('NW1 뉴스 3개(나쁜 링크 빼고) · 최신순 · 제목 끝 출처 떼고 기호 되돌림', it.length === 3 && it[0].title === '가장 최근 기사' && it[1].title === '비트코인 4년 주기 유지…BTC 어디까지 하락?' && it[1].src === 'BeInCrypto' && it[2].title === '[시세] 비트코인 "4만 1,949달러" 지킬까 & 롱 청산' && it[2].src === '코인리더스' && it.every((x) => x.link.startsWith('https://') && x.at > 0), JSON.stringify(it));
  const h = NEWS_HITS;
  const r2 = await core.news('BTCUSDT');
  ok('NW2 10분 안엔 다시 안 받음', NEWS_HITS === h && r2.cached === true);
  let bad = '';
  try { await core.news('ABCUSDT'); } catch (e) { bad = String(e.message); }
  ok('NW3 모르는 코인은 거절', bad === '모르는 코인');
  NEWS_FAIL = true;
  let err = '';
  try { await core.news('ETHUSDT'); } catch (e) { err = String(e.message); }
  ok('NW4 처음부터 못 받으면 오류', err === '뉴스 503', err);
  NEWS_FAIL = false;
}
// ⑬ 어제 성적(매일 9시): 모의·실전 같은 모양 — 거래 줄 + 잔고·열린 포지션·오토 줄
{
  const now = Date.parse('2026-12-07T10:00:00+09:00');
  const yAt = Date.parse('2026-12-06T12:00:00+09:00');
  BB.authFail = false; BB.equity = 1234.5;
  const savedPos = BB.pos;
  BB.pos = [{ symbol: 'BTCUSDT', side: 'Buy', size: '0.01', avgPrice: '60000', leverage: '10', markPrice: '60000', liqPrice: '0', takeProfit: '', stopLoss: '', unrealisedPnl: '0', positionIM: '60', positionValue: '600', positionIdx: 0, createdTime: '1' },
    { symbol: 'ETHUSDT', side: 'Buy', size: '0.1', avgPrice: '3000', leverage: '10', markPrice: '3000', liqPrice: '0', takeProfit: '', stopLoss: '', unrealisedPnl: '0', positionIM: '30', positionValue: '300', positionIdx: 0, createdTime: '1' }];
  await live.putLiveKey('dy', 'KEYdaily123', 'secretdaily');
  DB.trades.push(
    { user_id: 'dy', mode: 'paper', sym: 'BTCUSDT', at: yAt, pnl: 500 }, { user_id: 'dy', mode: 'paper', sym: 'BTCUSDT', at: yAt + 1, pnl: -100 },
    { user_id: 'dy', mode: 'live', sym: 'BTCUSDT', at: yAt, pnl: 3 }, { user_id: 'dy', mode: 'live', sym: 'ETHUSDT', at: yAt + 1, pnl: -1.2 }, { user_id: 'dy', mode: 'live', sym: 'SOLUSDT', at: yAt + 2, pnl: 0.5 },
    { user_id: 'dy', mode: 'live', sym: 'SOLUSDT', at: now - 3600e3, pnl: 99 }); // 오늘 거래는 안 셈
  DB.notify.push({ user_id: 'dy', tg_token: 'tok', tg_chat: 'chat', sent: [] });
  const stP = { balance: 13946.81, pos: {} };
  const runL = { on: true, env: 'live', runner: 'server' };
  const n0 = TG.length;
  const sent = await live.dailySummary('dy', await core.getNotify('dy'), stP, runL, M, now);
  const wantP = ['📊 [모의] 어제(12/06) 성적', '거래 2회 · 승 1 패 1 (50%) · 손익 +400.00 USDT', '잔고 13,946.81 USDT · 열린 포지션 0개 · 오토 꺼짐'].join('\n');
  const wantL = ['📊 [실전] 어제(12/06) 성적', '거래 3회 · 승 2 패 1 (67%) · 손익 +2.30 USDT', '잔고 1,234.50 USDT · 열린 포지션 2개 · 오토 켜짐'].join('\n');
  ok('DY1 모의·실전 따로 두 통 · 같은 모양(실전도 잔고·열린 포지션·오토)', sent === true && TG.length === n0 + 2 && TG[n0] === wantP && TG[n0 + 1] === wantL, TG.slice(n0).join(' || '));
  ok('DY2 같은 날은 한 번만', (await live.dailySummary('dy', await core.getNotify('dy'), stP, runL, M, now + 600e3)) === false && TG.length === n0 + 2);
  ok('DY3 9시 전엔 안 보냄', (await live.dailySummary('dy', { ...(await core.getNotify('dy')), last_daily: null }, stP, runL, M, Date.parse('2026-12-07T08:30:00+09:00'))) === false && TG.length === n0 + 2);
  DB.notify.push({ user_id: 'dy2', tg_token: 'tok', tg_chat: 'chat', sent: [] });
  const n4 = TG.length;
  await live.dailySummary('dy2', await core.getNotify('dy2'), { balance: 10000, pos: { BTCUSDT: {} } }, { on: true, env: 'paper' }, M, now);
  ok('DY4 실전 안 쓰면 모의 한 통만(오토 켜짐)', TG.length === n4 + 1 && TG[n4] === '📊 [모의] 어제(12/06) 성적\n거래 0회 · 손익 +0.00 USDT\n잔고 10,000.00 USDT · 열린 포지션 1개 · 오토 켜짐', TG.slice(n4).join(' || '));
  DB.notify.push({ user_id: 'dy3', tg_token: 'tok', tg_chat: 'chat', sent: [] });
  DB.trades.push({ user_id: 'dy3', mode: 'live', sym: 'BTCUSDT', at: yAt, pnl: -2 });
  const n5 = TG.length;
  await live.dailySummary('dy3', await core.getNotify('dy3'), { balance: 10000, pos: {} }, { on: false, env: 'live' }, M, now);
  ok('DY5 서버에 실전 키 없이 실전 거래만 있으면 실전 통은 잔고 대신 안내', TG.length === n5 + 2 && TG[n5 + 1] === '📊 [실전] 어제(12/06) 성적\n거래 1회 · 승 0 패 1 (0%) · 손익 -2.00 USDT\n잔고·포지션 확인 못 함 · 오토 꺼짐', TG.slice(n5).join(' || '));
  BB.pos = savedPos;
}
console.log(`\n총 ${pass + fail}개 중 통과 ${pass}개`);
Deno.exit(0);
