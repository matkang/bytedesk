// 회의 판정 백테스트 — 과거 봉(tests/bt_data, office_bt_fetch.mjs로 받음)으로 js/analysis.js meeting()을 그대로 돌려
//   오토 회의 진입(확신도 65%↑ · BTC 15분 흐름 같은 방향)과 익절·손절(판정의 목표·무효화)을 흉내 내 승률·수익을 셈
//   여러 '바꿔 볼 규칙'(VARIANTS)을 같은 데이터로 비교. 사용: node office_bt.mjs [변형이름...]
import { readFileSync, readdirSync } from 'node:fs';
import { meeting } from '../js/analysis.js';
import { DEFAULTS, marketTrend } from '../js/strategy.js';
import { ema, rsi } from '../js/ind.js';

const DIR = new URL('./bt_data/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const D = Object.fromEntries(files.map((f) => { const j = JSON.parse(readFileSync(new URL(f, DIR))); return [j.sym, j]; }));
const LEV = 20;
const FEE = 0.055 * 2; // 시장가 수수료 왕복(%, 명목 기준)
const cfg = { ...DEFAULTS.auto, lev: LEV };

// 시각 T까지 닫힌 봉 n개
function upto(bars, ms, T, n, from) {
  let i = from.i;
  while (i + 1 < bars.length && bars[i + 1].t + ms <= T) i++;
  from.i = i;
  if (i < 0 || bars[i].t + ms > T) return [];
  return bars.slice(Math.max(0, i - n + 1), i + 1);
}
const before = (arr, T, n) => { let k = arr.length - 1; while (k >= 0 && arr[k].t > T) k--; return arr.slice(Math.max(0, k - n + 1), k + 1); };

// ── 판정 미리 계산(심볼·5분봉마다 한 번) ──
function verdicts(sym) {
  const d = D[sym];
  const btc = D.BTCUSDT;
  const p15 = { i: -1 }, p60 = { i: -1 }, pb = { i: -1 };
  const out = [];
  for (let i = 300; i < d.k5.length; i++) {
    const T = d.k5[i].t + 300e3; // 이 5분봉이 닫힌 때
    const b5 = d.k5.slice(i - 299, i + 1);
    const b15 = upto(d.k15, 900e3, T, 299, p15);
    const b60 = upto(d.k60, 3600e3, T, 299, p60);
    const day = d.k5.slice(Math.max(0, i - 287), i + 1);
    const px = d.k5[i].c;
    const fr = before(d.fr, T, 1)[0];
    const ticker = {
      last: px, funding: fr ? fr.rate : NaN,
      high24: Math.max(...day.map((b) => b.h)), low24: Math.min(...day.map((b) => b.l)),
      pct: (px / day[0].o - 1) * 100, turnover: day.reduce((a, b) => a + (b.to || 0), 0),
    };
    const m = meeting(sym, { b5, b15, b60, oi: before(d.oi, T, 25), ratio: before(d.ls, T, 24), fng: null, ticker }, cfg);
    if (!m) continue;
    const bt15 = sym === 'BTCUSDT' ? b15 : upto(btc.k15, 900e3, T, 299, pb);
    const c60 = b60.map((b) => b.c);
    const e20 = ema(c60, 20), e50 = ema(c60, 50);
    const j = c60.length - 1;
    const tags = Object.fromEntries(m.steps.filter((s) => ['tech', 'fund', 'issue', 'mood', 'safe'].includes(s.id)).map((s) => [s.id, s]));
    const dirTag = m.final === 'long' ? 'LONG' : 'SHORT';
    const agree = ['tech', 'fund', 'issue', 'mood'].filter((k) => tags[k] && tags[k].tag === dirTag).length;
    const r5 = rsi(b5.map((b) => b.c), 14);
    out.push({
      i, T, m, px, mkt: marketTrend(bt15),
      h1: e20[j] > e50[j] ? 'up' : 'down',
      h1slope: (e20[j] - e20[j - 3]) / e20[j] * 100,
      agree, rsi: r5[r5.length - 1],
      worries: m.final === 'flat' ? 0 : (tags.safe && tags.safe.text.includes('특별한 위험') ? 0 : (tags.safe ? tags.safe.text.split('. ').filter(Boolean).length : 0)),
    });
  }
  return out;
}

// ── 매매 흉내: 한 코인에 포지션 하나, 판정 목표·무효화로 청산(같은 봉에 둘 다 닿으면 손절로 침) ──
function simulate(sym, vs, v) {
  const d = D[sym];
  const trades = [];
  let busyUntil = -1;
  for (const x of vs) {
    if (x.i <= busyUntil) continue;
    const m = x.m;
    if (m.final === 'flat' || !m.plan) continue;
    if (m.conf < (v.minConf ?? 65)) continue;
    const side = m.final;
    if (x.mkt && ((x.mkt === 'up' && side === 'short') || (x.mkt === 'down' && side === 'long'))) continue; // BTC 흐름 반대
    if (v.filter && !v.filter(x, side)) continue;
    const entry = x.px;
    const slD = Math.abs(m.plan.sl - entry) * (v.slMul || 1);
    const rr = v.rr ?? 2;
    const dir = side === 'long' ? 1 : -1;
    const sl = entry - dir * slD;
    const tp = entry + dir * slD * rr;
    let exit = null, k = x.i + 1;
    const maxK = v.maxBars ? Math.min(d.k5.length - 1, x.i + v.maxBars) : d.k5.length - 1;
    for (; k <= maxK; k++) {
      const b = d.k5[k];
      const hitSl = side === 'long' ? b.l <= sl : b.h >= sl;
      const hitTp = side === 'long' ? b.h >= tp : b.l <= tp;
      if (hitSl) { exit = sl; break; }
      if (hitTp) { exit = tp; break; }
    }
    if (exit == null) { if (!v.maxBars || k > d.k5.length - 1) break; exit = d.k5[maxK].c; k = maxK; } // 데이터 끝 = 버림, 시간 제한 = 종가 청산
    const movePct = dir * (exit / entry - 1) * 100 - FEE;
    trades.push({ sym, side, conf: m.conf, at: x.T, bars: k - x.i, movePct, roe: movePct * LEV, slPct: slD / entry * 100 });
    busyUntil = k;
  }
  return trades;
}

function stats(ts) {
  const n = ts.length;
  if (!n) return { n: 0 };
  const w = ts.filter((t) => t.movePct > 0);
  const gw = w.reduce((a, t) => a + t.roe, 0);
  const gl = -ts.filter((t) => t.movePct <= 0).reduce((a, t) => a + t.roe, 0);
  // 복리: 매번 잔고의 20%를 증거금으로(앱 firstPct 20) — 잔고 변화 %
  let eq = 1;
  for (const t of [...ts].sort((a, b) => a.at - b.at)) eq *= 1 + 0.2 * Math.max(-1, t.roe / 100);
  return { n, win: (w.length / n * 100).toFixed(1), avgRoe: (ts.reduce((a, t) => a + t.roe, 0) / n).toFixed(1), pf: gl ? (gw / gl).toFixed(2) : '∞', eq: ((eq - 1) * 100).toFixed(1), hrs: (ts.reduce((a, t) => a + t.bars, 0) / n / 12).toFixed(1) };
}

export const VARIANTS = {
  base: {},
  'conf70': { minConf: 70 },
  'conf75': { minConf: 75 },
  'agree3': { filter: (x) => x.agree >= 3 },
  'agree2': { filter: (x) => x.agree >= 2 },
  'h1같은방향': { filter: (x, s) => (s === 'long' ? x.h1 === 'up' : x.h1 === 'down') },
  'BTC뚜렷할때만': { filter: (x, s) => x.mkt === (s === 'long' ? 'up' : 'down') },
  'RSI극단피함': { filter: (x, s) => (s === 'long' ? x.rsi < 65 : x.rsi > 35) },
  '걱정0~1': { filter: (x) => x.worries <= 1 },
  '숏만': { filter: (x, s) => s === 'short' },
  'rr1.5': { rr: 1.5 },
  'rr2.5': { rr: 2.5 },
  'rr3': { rr: 3 },
  '손절1.3배': { slMul: 1.3 },
  '6시간제한': { maxBars: 72 },
  'h1+RSI': { filter: (x, s) => (s === 'long' ? x.h1 === 'up' && x.rsi < 65 : x.h1 === 'down' && x.rsi > 35) },
};

const want = process.argv.slice(2);
const V = want.length ? Object.fromEntries(want.map((k) => [k, VARIANTS[k]])) : VARIANTS;
const t0 = Date.now();
const pre = Object.fromEntries(Object.keys(D).map((s) => [s, verdicts(s)]));
const days = (D.BTCUSDT.k5.length - 300) / 288;
console.log(`데이터 ${days.toFixed(0)}일 · 코인 ${Object.keys(D).join(',')} · 판정 계산 ${((Date.now() - t0) / 1000).toFixed(0)}초`);
console.log('변형'.padEnd(14), '거래', '승률%', '평균ROE%', 'PF', '잔고%(20%씩 복리)', '평균보유h', '| 롱(거래/승률)', '숏(거래/승률)');
for (const [name, v] of Object.entries(V)) {
  const all = Object.keys(D).flatMap((s) => simulate(s, pre[s], v));
  const s = stats(all);
  const L = stats(all.filter((t) => t.side === 'long')), S2 = stats(all.filter((t) => t.side === 'short'));
  console.log(name.padEnd(14), String(s.n).padStart(4), String(s.win).padStart(6), String(s.avgRoe).padStart(8), String(s.pf).padStart(5), String(s.eq).padStart(10), String(s.hrs).padStart(8), `| ${L.n}/${L.win ?? '-'}`, `${S2.n}/${S2.win ?? '-'}`);
}
