// 3.6.6: 진입 규칙 '추세 눌림 35'(엔진) + 회의 거르기(추세 같은 방향·보고서 3개↑) — node pull_unit.mjs
const J = new URL('../js/', import.meta.url).href;
const state = await import(J + 'state.js');
const paper = await import(J + 'paper.js');
const strategy = await import(J + 'strategy.js');
const engine = await import(J + 'engine.js');
const { S } = state;
let n = 0, ok = 0;
const check = (name, c, d = '') => { n++; if (c) ok++; console.log(`${c ? 'PASS' : 'FAIL'} ${name}${d ? `  — ${d}` : ''}`); };

const now = Date.now();
// 오르는 추세 봉(15분·1시간): 꾸준히 오르고 흔들림 조금
const trend = (ms, dir, len = 200) => Array.from({ length: len }, (_, i) => { const c = 100 + dir * i * 0.2 + Math.sin(i) * 0.3; return { t: now - (len - i + 1) * ms, o: c - dir * 0.1, h: c + 0.5, l: c - 0.5, c, v: 1 }; });
// 5분봉: 오르다가 마지막 12봉 연속으로 내림 → RSI 35 밑
const dip = (drop = true) => Array.from({ length: 300 }, (_, i) => { const c = i < 288 ? 100 + Math.sin(i / 3) * 0.3 : 100 - (drop ? (i - 287) * 0.25 : 0) + (drop ? 0 : Math.sin(i) * 0.3); return { t: now - (300 - i) * 300e3, o: c, h: c + 0.1, l: c - 0.1, c, v: 1 }; });

// 1) 신호 계산
const up15 = trend(900e3, 1), up60 = trend(3600e3, 1), dn60 = trend(3600e3, -1);
const sig = strategy.pullSignal(dip(), up15, up60);
check('S1 오름 추세 + 5분 RSI 35 밑 → 롱', sig && sig.side === 'long' && sig.rsi < 35, JSON.stringify(sig && { side: sig.side, rsi: sig.rsi }));
check('S2 손절 = ATR×2 · 익절 = 손절 거리×2', sig && Math.abs((sig.plan.tp - sig.price) - 2 * (sig.price - sig.plan.sl)) < 1e-9 && sig.plan.slD > 0);
check('S3 1시간 추세가 반대면 신호 없음', strategy.pullSignal(dip(), up15, dn60) === null);
check('S4 RSI가 안 눌리면 신호 없음', strategy.pullSignal(dip(false), up15, up60) === null);
check('S5 규칙 목록에 추세 눌림 35 · 5분봉으로 판단', strategy.RULES.trend35 && strategy.ruleTf({ rule: 'trend35', tf: '60' }) === '5' && strategy.ruleTf({ rule: 'rsibb', tf: '60' }) === '60' && !strategy.needsHtf({ rule: 'trend35' }));

// 2) 엔진: 추세 눌림 35로 진입
let px = 0;
await paper.load(() => px, () => {});
await paper.reset(100000);
S.client = paper.createPaperClient();
S.mode = 'paper';
S.market = { instrument: async () => ({ tick: 0.0001, step: 0.001, minQty: 0.001, maxLev: 100, minNotional: 5 }) };
let b15 = up15, b60 = up60;
let meet = null;
const refresh = async () => { S.wallet = await S.client.wallet(); S.positions = await S.client.positions(); };
const officePlan = (m) => { const p = S.tickers[m.sym].last; const dir = m.final === 'long' ? 1 : -1; return { px: p, sl: p * (1 - dir * 0.01), tp: p * (1 + dir * 0.02), moved: 0, slPct: 1 }; };
engine.init({ refresh, meetingFor: async () => meet, barsFor: async (s, tf) => (tf === '15' ? b15 : b60), officePlan }, false);
function start(auto, bars5) {
  S.settings = strategy.merge({ auto: { firstPct: 10, lev: 10, btcAlign: false, ...auto } });
  S.bars = { ETHUSDT: bars5 };
  px = bars5[bars5.length - 1].c;
  S.tickers = { ETHUSDT: { last: px } };
  S.run = { on: true, startedAt: Date.now(), until: 0, maxTrades: 200, symbols: ['ETHUSDT'], count: 0, env: 'paper', trades: {} };
}
const pos = () => (S.positions || []).find((p) => p.symbol === 'ETHUSDT');
start({ source: 'rule', rule: 'trend35', tf: '60' }, dip());
await engine.serverTick(); await refresh();
let p = pos(); let t = S.run.trades.ETHUSDT;
check('E1 1시간봉 설정이어도 5분봉으로 추세 눌림 진입(롱)', p && p.side === 'long' && t && t.pull === 1, JSON.stringify(t));
check('E2 손절·익절이 정해진 거리(익절 = 손절 거리×2)', t && Math.abs((t.tp - px) - 2 * (px - t.sl)) < 0.01 && Math.abs(p.tp - t.tp) < 0.01, `${t && t.sl}/${t && t.tp} @${px}`);
check('E3 기록에 [추세 눌림]', S.logs.some((l) => /\[추세 눌림\]/.test(l.text)));
const sz = p ? p.size : 0;
S.run.seen = {}; t.lastAddAt = 0; t.openedAt = Date.now() - 3600e3;
await engine.serverTick(); await refresh();
check('E4 같은 신호가 또 나와도 추가 매수 없음', pos() && pos().size === sz);

// 새 계좌로: RSI 안 눌리면 진입 없음
await paper.reset(100000); S.client = paper.createPaperClient(); S.positions = [];
start({ source: 'rule', rule: 'trend35', tf: '5' }, dip(false));
await engine.serverTick(); await refresh();
check('E5 눌림 없으면 진입 안 함', !pos() && !S.run.trades.ETHUSDT);

// 3) 회의 거르기: 추세 같은 방향만
const M = (side, tags = 4) => ({ sym: 'ETHUSDT', final: side, conf: 80, summary: '테스트', plan: { entry: 100, sl: 99, tp: 102 }, steps: ['tech', 'fund', 'issue', 'mood'].map((id, i) => ({ id, tag: i < tags ? (side === 'long' ? 'LONG' : 'SHORT') : 'HOLD' })) });
await paper.reset(100000); S.client = paper.createPaperClient(); S.positions = [];
start({ source: 'office', tf: '5', officeTrend: true }, dip(false)); b60 = dn60; meet = M('long');
await engine.serverTick(); await refresh();
check('F1 추세 같은 방향만: 1시간 추세 반대면 회의 롱 진입 안 함', !pos() && S.logs.some((l) => /추세가 롱 방향이 아니라/.test(l.text)));
b60 = up60; S.run.seen = {};
await engine.serverTick(); await refresh();
check('F2 1시간·15분 다 오름이면 진입', pos() && pos().side === 'long' && S.run.trades.ETHUSDT.src === 'office');
await paper.reset(100000); S.client = paper.createPaperClient(); S.positions = [];
start({ source: 'office', tf: '5', officeAgree: 3 }, dip(false)); meet = M('long', 2);
await engine.serverTick(); await refresh();
check('F3 보고서 3개↑만: 2개면 진입 안 함', !pos() && S.logs.some((l) => /같은 방향 보고서 2개라/.test(l.text)));
meet = M('long', 3); S.run.seen = {};
await engine.serverTick(); await refresh();
check('F4 3개면 진입', pos() && pos().side === 'long');
check('F5 기본값은 둘 다 끔(켜져 있는 오토 그대로)', strategy.DEFAULTS.auto.officeTrend === false && strategy.DEFAULTS.auto.officeAgree === 0 && strategy.officeAgree(M('short', 3)) === 3);
console.log(`총 ${n}개 중 통과 ${ok}개`);
process.exit(0);
