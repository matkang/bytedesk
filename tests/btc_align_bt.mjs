// 'BTC 흐름과 같은 방향만'(auto.btcAlign) 켬/끔 비교 — 규칙 진입 백테스트(js/backtest.js simulate 그대로)
//   과거 봉: tests/bt_data(office_bt_fetch.mjs로 받음). 5개 코인을 한 잔고로 같이 돌림(앱 백테스트와 같은 방식).
//   켬 = 앱처럼 BTC 15분봉 흐름(strategy.marketTrend)이 '오름'이면 숏 신호, '내림'이면 롱 신호를 건너뜀(애매하면 둘 다 들어감).
//   끔 = 신호 그대로. 끔 결과의 거래를 진입 때 BTC 흐름(같음·애매·반대)으로 나눠, 켜면 빠지는 '반대' 거래만 따로도 봄.
//   사용: node btc_align_bt.mjs   (설정은 아래 BASE = 형 지금 오토 설정)
//   한계: 같은 방향 추가 매수(addMax)·'가격 너무 움직이면 안 들어감'(maxMovePct)은 앱 백테스트처럼 흉내 안 냄.
import { readFileSync, readdirSync } from 'node:fs';
import { simulate, prepare, signalAt, TF_MS } from '../js/backtest.js';
import { DEFAULTS, marketTrend } from '../js/strategy.js';

const DIR = new URL('./bt_data/', import.meta.url);
const D = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => { const j = JSON.parse(readFileSync(new URL(f, DIR))); return [j.sym, j]; }));
const STEP = { BTCUSDT: '0.001', ETHUSDT: '0.01', SOLUSDT: '0.1', XRPUSDT: '1', DOGEUSDT: '1' };
const inst = (s) => ({ step: STEP[s] || '0.001', minQty: Number(STEP[s] || 0.001), minNotional: 5, maxLev: 100, maxQty: 1e12 });
const FROM = Date.UTC(2026, 5, 13); // 모든 봉 길이에서 신호·BTC 흐름 계산이 되는 날부터(회의 백테스트와 같은 구간)
const P = [Date.UTC(2026, 7, 15), Date.UTC(2026, 9, 4)]; // 구간: 옆걸음(~8/15) · 오름(~10/4) · 폭락(10/4~)

// 형 지금 오토 설정(서버 kv, 2026-12-06): 1시간봉 · RSI+밴드 · 30배 · 1차 20% · 익절 ROE 20% · 손절 ROE 10% · 약한 신호 제외 · 물타기 기본
const BASE = { ...DEFAULTS.auto, tf: '60', rule: 'rsibb', lev: 30, firstPct: 20, tpPct: 20, slPct: 10, skipWeak: true, exit: 'roe', autoSl: true, slAfterStage: 4 };
const PRO = { ...DEFAULTS.pro };

// BTC 15분봉 흐름: 시각 T까지 닫힌 15분봉 300개로 marketTrend(앱 engine.marketDir와 같은 식)
const bk = D.BTCUSDT.k15;
const trend = bk.map((_, j) => (j < 60 ? null : marketTrend(bk.slice(Math.max(0, j - 299), j + 1))));
function btcAt(T) { // 이분 탐색: t + 15분 <= T 인 마지막 봉
  let lo = 0; let hi = bk.length - 1; let k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bk[m].t + 900e3 <= T) { k = m; lo = m + 1; } else hi = m - 1; }
  return k < 0 ? null : trend[k];
}
const rel = (side, md) => (!md ? 'mid' : (md === 'up') === (side === 'long') ? 'same' : 'against');

function run(cfg, align) {
  const tf = cfg.tf;
  const ms = TF_MS[tf];
  const key = { 5: 'k5', 15: 'k15', 60: 'k60' }[tf];
  const data = {};
  for (const s of Object.keys(D)) { const bars = D[s][key]; data[s] = { bars, fund: D[s].fr, P: prepare(bars, tf), inst: inst(s) }; }
  let blocked = 0;
  const signalFn = (bars, Pp, i, c) => {
    const T = bars[i].t + ms;
    if (T < FROM) return null;
    const sig = signalAt(bars, Pp, i, c);
    if (!sig) return sig;
    if (align && rel(sig.side, btcAt(T)) === 'against' && !(c.skipWeak && sig.strength === 'weak')) { blocked += 1; return null; }
    return sig;
  };
  const r = simulate(data, cfg, PRO, { start: 10000, tf, signalFn });
  for (const t of r.trades) t.btc = rel(t.side, btcAt(t.openT));
  return { r, blocked };
}

const g = (list) => {
  const w = list.filter((x) => x.pnl > 0); const l = list.filter((x) => x.pnl <= 0);
  const sw = w.reduce((a, x) => a + x.pnl, 0); const sl = -l.reduce((a, x) => a + x.pnl, 0);
  return { n: list.length, win: list.length ? (w.length / list.length * 100).toFixed(1) : '-', pf: sl ? (sw / sl).toFixed(2) : (sw ? '∞' : '-'), pnl: (sw - sl).toFixed(0) };
};
const line = (o) => `${o.n}번 · 승률 ${o.win}% · 손익비 ${o.pf} · 손익 ${o.pnl}`;
const per = (ts) => [ts.filter((t) => t.openT < P[0]), ts.filter((t) => t.openT >= P[0] && t.openT < P[1]), ts.filter((t) => t.openT >= P[1])].map((a) => { const x = g(a); return `${x.n}/${x.win}%/PF${x.pf}`; }).join(' · ');

const SCEN = [
  ['형 설정 그대로(1시간봉 · 약한 신호 제외)', BASE],
  ['1시간봉 · 약한 신호 포함', { ...BASE, skipWeak: false }],
  ['15분봉 · 약한 신호 제외', { ...BASE, tf: '15' }],
  ['15분봉 · 약한 신호 포함', { ...BASE, tf: '15', skipWeak: false }],
  ['5분봉 · 약한 신호 제외', { ...BASE, tf: '5' }],
];
const want = process.argv.slice(2).map(Number).filter(Number.isFinite);
console.log(`규칙 진입 백테스트 · ${new Date(FROM).toISOString().slice(0, 10)} ~ 2026-12-06 · 코인 ${Object.keys(D).join(',')} · 시작 잔고 10000`);
for (const [ix, [name, cfg]] of SCEN.entries()) {
  if (want.length && !want.includes(ix)) continue;
  const on = run(cfg, true); const off = run(cfg, false);
  console.log(`\n■ ${name}`);
  for (const [lab, x] of [['켬', on], ['끔', off]]) {
    const r = x.r;
    console.log(`  BTC ${lab}: 수익률 ${r.ret.toFixed(1)}% · 최대 낙폭 ${(r.mdd * 100).toFixed(1)}% · ${line(g(r.trades))} · 청산 ${r.liqs}번${lab === '켬' ? ` · 막은 신호 ${x.blocked}개` : ''}${r.broke ? ' · 잔고 바닥' : ''}`);
    console.log(`      구간(거래/승률/손익비) 옆걸음 · 오름 · 폭락: ${per(r.trades)}`);
  }
  const by = (k) => off.r.trades.filter((t) => t.btc === k);
  console.log(`  끔 거래를 BTC 흐름으로 나눔 — 같음: ${line(g(by('same')))} | 애매: ${line(g(by('mid')))} | 반대(켜면 빠짐): ${line(g(by('against')))}`);
}
