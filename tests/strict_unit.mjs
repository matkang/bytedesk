// 프로 'BTC 뚜렷할 때만'(pro.btcStrict): 새 진입은 BTC 15분 흐름이 같은 방향으로 뚜렷할 때만 — 애매·반대면 건너뜀, 끄면 예전 그대로
import assert from 'node:assert/strict';
const J = new URL('../js/', import.meta.url).href;
const state = await import(J + 'state.js');
const paper = await import(J + 'paper.js');
const strategy = await import(J + 'strategy.js');
const engine = await import(J + 'engine.js');
const { S } = state;
let pass = 0; let total = 0;
const check = (name, ok, info = '') => { total += 1; if (ok) pass += 1; console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` ${info}`}`); };
let price = 100;
await paper.load(() => price, () => {});
S.mode = 'paper';
S.tickers = { BTCUSDT: { last: 100 } };
S.market = { instrument: async () => ({ tick: 0.01, step: 0.001, minQty: 0.001, maxLev: 100, minNotional: 5 }) };
const t0 = Date.now() - 400 * 300e3;
S.bars = { BTCUSDT: Array.from({ length: 400 }, (_, i) => ({ t: t0 + i * 300e3, o: 100, h: 100.2, l: 99.8, c: 100 + Math.sin(i) * 0.05, v: 1 })) };
const flat = Array.from({ length: 120 }, (_, i) => ({ t: i * 900e3, o: 100, h: 100.2, l: 99.8, c: 100, v: 1 })); // 흐름 애매(marketTrend = null)
const up = Array.from({ length: 120 }, (_, i) => ({ t: i * 900e3, o: 100 + i, h: 101 + i, l: 99 + i, c: 100.5 + i, v: 1 }));
const officePlan = (m) => { const px = S.tickers[m.sym].last; const dir = m.final === 'long' ? 1 : -1; return { px, sl: px * (1 - dir * 0.03), tp: px * (1 + dir * 0.06), moved: 0, slPct: 3 }; };
const refresh = async () => { S.wallet = await S.client.wallet(); S.positions = await S.client.positions(); };

// 한 번 돌려 보기: 판정 방향 · BTC 15분봉 · 프로 켬/끔 · btcAlign → 들어갔는지
async function tryOpen(verdict, btc, strict, align = true) {
  await paper.reset(100000);
  S.client = paper.createPaperClient();
  S.settings = strategy.merge({ auto: { source: 'office', officeTf: '1', tf: '5', firstPct: 10, lev: 10, btcAlign: align }, pro: { v: 3, btcStrict: strict } });
  S.logs = [];
  S.run = { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 200, symbols: ['BTCUSDT'], count: 0, env: 'paper', trades: {} };
  engine.init({ refresh, meetingFor: async (sym) => ({ sym, final: verdict, conf: 80, summary: '테스트', plan: { entry: 100, sl: verdict === 'long' ? 97 : 103, tp: verdict === 'long' ? 106 : 94 } }), barsFor: async (sym, tf) => (tf === '15' ? btc : S.bars.BTCUSDT), officePlan }, false);
  await refresh();
  await engine.serverTick(); await refresh();
  return S.positions.length > 0;
}

check('B1 기본값: 끔', strategy.DEFAULTS.pro.btcStrict === false && strategy.merge({}).pro.btcStrict === false);
check('B2 끔 + BTC 애매 → 예전처럼 들어감', await tryOpen('short', flat, false));
check('B3 켬 + BTC 애매 → 안 들어감', !(await tryOpen('short', flat, true)));
check('B3b 기록: 뚜렷하지 않아 건너뜀', S.logs.some((l) => /BTC 흐름이 뚜렷하지 않아 건너뜀/.test(l.text)), JSON.stringify(S.logs.map((l) => l.text)));
check('B4 켬 + BTC 오름 + 롱 → 들어감', await tryOpen('long', up, true));
check('B5 켬 + BTC 오름 + 숏 → 안 들어감(반대)', !(await tryOpen('short', up, true)));
check('B5b 기록: 반대(오름)', S.logs.some((l) => /BTC 흐름이 반대\(오름\)/.test(l.text)));
check('B6 끔 + BTC 오름 + 숏 → btcAlign이 막음(예전 그대로)', !(await tryOpen('short', up, false)));
check('B7 btcAlign 끔 + 켬 + BTC 애매 → 그래도 안 들어감', !(await tryOpen('long', flat, true, false)));
check('B8 btcAlign 끔 + 켬 + BTC 오름 + 롱 → 들어감', await tryOpen('long', up, true, false));
check('B9 btcAlign 끔 + 끔 + BTC 오름 + 숏 → 들어감(필터 없음)', await tryOpen('short', up, false, false));

// ── 점검(3.3.4): 실전 배율 30배 상한 · 같은 기록 10분 안엔 한 번만 ──
async function openLev(env, lev) {
  await paper.reset(100000);
  const pc = paper.createPaperClient();
  S.client = env === 'paper' ? pc : { ...pc, env };
  S.settings = strategy.merge({ auto: { source: 'office', officeTf: '1', tf: '5', firstPct: 10, lev, btcAlign: false }, pro: { v: 3, on: false } });
  S.logs = [];
  S.run = { on: true, startedAt: Date.now(), until: Date.now() + 3600e3, maxTrades: 200, symbols: ['BTCUSDT'], count: 0, env, trades: {} };
  engine.init({ refresh, meetingFor: async (sym) => ({ sym, final: 'long', conf: 80, summary: '테스트', plan: { entry: 100, sl: 97, tp: 106 } }), barsFor: async (sym, tf) => (tf === '15' ? up : S.bars.BTCUSDT), officePlan }, false);
  await refresh(); await engine.serverTick(); await refresh();
  return S.run.trades.BTCUSDT && S.run.trades.BTCUSDT.lev;
}
check('L1 실전 + 배율 50 → 30배로 들어감', (await openLev('live', 50)) === 30);
check('L2 모의 + 배율 50 → 설정 그대로 50배', (await openLev('paper', 50)) === 50);
check('L3 실전 + 배율 20 → 그대로 20배', (await openLev('live', 20)) === 20);
// 기록의 증거금 = 실제 주문 수량 기준(3.3.7): 최소 단위로 내림하면 목표(잔고 × %)보다 작음
const inst0 = S.market.instrument;
S.market = { instrument: async () => ({ tick: 0.01, step: '300', minQty: 300, maxLev: 100, minNotional: 5 }) }; // 목표 1000개 → 900개로 내림
await openLev('paper', 10);
const op1 = S.logs.find((l) => l.kind === 'open');
check('M1 진입 기록 증거금 = 실제 수량(900개 × 100 ÷ 10배 = 9000)', op1 && /증거금 9000\.00 /.test(op1.text) && !/10000\.00/.test(op1.text), op1 && op1.text);
await paper.reset(100000); S.client = paper.createPaperClient(); S.settings.pro = { ...S.settings.pro, web: true, webN: 3 }; S.run.trades = {}; S.run.seen = {}; S.logs = [];
S.market = { instrument: async () => ({ tick: 0.01, step: '100', minQty: 100, maxLev: 100, minNotional: 5 }) }; // 목표 1000개 → 3칸 × 300개
await refresh(); await engine.serverTick(); await refresh();
const op2 = S.logs.find((l) => l.kind === 'open');
check('M2 거미줄: 지금 들어간 칸(3000) + 다 채우면(9000)', op2 && /증거금 3000\.00 USDT\(모의\) · 거미줄 1\/3칸 먼저\(다 채우면 9000\.00 USDT\(모의\)\)/.test(op2.text), op2 && op2.text);
check('M3 entryPlan.used = 실제 수량 기준', strategy.entryPlan({ available: 1000, price: 100, lev: 10, pct: 10, inst: { step: '0.3', minQty: 0.3, minNotional: 5, maxQty: 1e9 } }).used.toFixed(2) === '99.00');
S.market = { instrument: inst0 };
S.logs = [];
await state.log('info', 'BTCUSDT', '[회의] BTC 확신도 60%라 진입 안 함(진입은 65% 이상)');
await state.log('info', 'BTCUSDT', '[회의] BTC 확신도 62%라 진입 안 함(진입은 65% 이상)');
await state.log('info', 'ETHUSDT', '[회의] ETH 확신도 62%라 진입 안 함(진입은 65% 이상)');
await state.log('open', 'BTCUSDT', 'BTC 롱 진입');
await state.log('open', 'BTCUSDT', 'BTC 롱 진입');
check('D1 같은 말(숫자만 다름)은 10분 안엔 한 번만 · 다른 코인·진입 기록은 그대로', S.logs.length === 4, JSON.stringify(S.logs.map((l) => l.text)));
S.logs[S.logs.length - 1].t -= 11 * 60e3;
await state.log('info', 'BTCUSDT', '[회의] BTC 확신도 61%라 진입 안 함(진입은 65% 이상)');
check('D2 10분 지나면 다시 남김', S.logs.length === 5);
console.log(`총 ${total}개 중 통과 ${pass}개`);
process.exit(pass === total ? 0 : 1);
