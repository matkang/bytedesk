// 회의 진입 백테스트(backtest.simulate office 옵션) 단위 시험 — node obt_unit.mjs
import * as bt from '../js/backtest.js';
import { officeOpt, officeVariants, officeEvery, downloadSeries, officeGrid, pickBest, pullRows } from '../js/officebt.js';
import { DEFAULTS } from '../js/strategy.js';

let n = 0, ok = 0;
const check = (name, c, d = '') => { n++; if (c) ok++; console.log(`${c ? 'PASS' : 'FAIL'} ${name}${d ? `  — ${d}` : ''}`); };
const T0 = Date.UTC(2026, 0, 1);
// 평평한 봉 400개(가격 100) — path로 특정 봉의 고가·저가를 바꿈
function bars(path = {}) {
  return Array.from({ length: 400 }, (_, i) => { const p = path[i] || {}; return { t: T0 + i * 300e3, o: 100, h: p.h ?? 100.05, l: p.l ?? 99.95, c: p.c ?? 100, v: 1 }; });
}
const inst = { step: 0.001, minQty: 0.001, minNotional: 5, maxQty: 1e9, maxLev: 100, tick: 0.01 };
const cfg = { ...DEFAULTS.auto, lev: 10, firstPct: 10, officeMinConf: 65, officeConfirm: 1, officeRr: 2, addMax: 3, addGapMin: 15, addMinConf: 75, addConfirm: 2, btcAlign: true };
const pro = { ...DEFAULTS.pro, on: false };
function run(b, v, c = cfg, p = pro) {
  const data = { ETHUSDT: { bars: b, fund: [], P: bt.prepare(b, '5'), inst } };
  return bt.simulate(data, c, p, { tf: '5', from: T0, office: officeOpt(c, p, { ETHUSDT: v }) });
}
const V = (o) => { const a = new Array(400); for (const [i, x] of Object.entries(o)) a[i] = x; return a; };
const L = (conf, extra = {}) => ({ side: 'long', conf, slD: 0.01, mkt: 'up', ...extra });

// 1) 확신도 70 롱 판정 → 100에 진입, 손절 99 · 익절 102(손절 거리 1% × 2) → 102 닿으면 익절
let r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70) }));
check('U1 회의 판정으로 진입 · 판정 손절 거리×2에서 익절', r.n === 1 && r.trades[0].reason === '익절' && Math.abs(r.trades[0].exit - 102) < 1e-9 && r.trades[0].src === 'office', JSON.stringify(r.trades[0] && { reason: r.trades[0].reason, exit: r.trades[0].exit }));
r = run(bars({ 20: { l: 98.9 } }), V({ 10: L(70) }));
check('U2 손절 99에서 손절', r.n === 1 && r.trades[0].reason === '손절' && Math.abs(r.trades[0].exit - 99) < 1e-9);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(60) }));
check('U3 확신도 기준(65) 밑이면 진입 안 함', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70) }), { ...cfg, officeConfirm: 2 });
check('U4 2번 연속 기준: 한 번이면 진입 안 함', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70), 11: L(70) }), { ...cfg, officeConfirm: 2 });
check('U5 2번 연속 같은 방향이면 두 번째에 진입', r.n === 1 && r.trades[0].openT === T0 + 12 * 300e3);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70), 11: null, 12: L(70) }), { ...cfg, officeConfirm: 2 });
check('U6 사이에 관망이 끼면 다시 셈', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { mkt: 'down' }) }));
check('U7 BTC 흐름 반대면 건너뜀', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { mkt: 'down' }) }), { ...cfg, btcAlign: false });
check('U8 BTC 흐름 안 보면 진입', r.n === 1);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { mkt: null }) }), cfg, { ...pro, btcStrict: true });
check('U9 프로 BTC 뚜렷할 때만: 흐름 애매하면 건너뜀', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: { ...L(70), side: 'short' } }), { ...cfg, btcAlign: false });
check('U10 숏 판정: 익절 98 · 102 닿으면 손절(101)', r.n === 1 && r.trades[0].side === 'short' && r.trades[0].reason === '손절');
// 추가 매수: 간격 3봉(15분) 뒤 확신도 75↑ 같은 방향 2번 연속 → 추가, 손절·익절은 새 판정 기준으로
const addPath = { 13: { c: 99.6, l: 99.5 }, 14: { c: 99.6, l: 99.5 }, 15: { c: 99.6, l: 99.5 }, 30: { h: 101.7 } };
r = run(bars(addPath), V({ 10: L(70), 14: L(80), 15: L(80) }));
const t = r.trades[0];
check('U11 회의 추가 매수(2번 연속 · 확신도 75↑) 후 새 판정 익절에서 닫힘', r.n === 1 && t.adds === 1 && t.reason === '익절' && Math.abs(t.exit - 99.6 * 1.02) < 1e-6, JSON.stringify(t && { adds: t.adds, reason: t.reason, exit: t.exit, avg: t.avg }));
r = run(bars(addPath), V({ 10: L(70), 14: L(80), 15: L(80) }), { ...cfg, addMax: 0 });
check('U12 추가 매수 끔이면 첫 진입 익절(102)까지 기다림', r.trades[0].adds === 0 && r.trades[0].reason === '기간 끝');
r = run(bars(addPath), V({ 10: L(70), 11: L(80), 12: L(80) }));
check('U13 간격(15분) 안의 판정은 추가 안 함', r.trades[0].adds === 0);
r = run(bars(addPath), V({ 10: L(70), 14: L(70), 15: L(70) }));
check('U14 추가 매수 확신도(75) 밑이면 추가 안 함', r.trades[0].adds === 0);
// 회의 진입은 물타기(규칙 dca) 안 함
r = run(bars({ 15: { c: 97, l: 96.9 }, 16: { c: 97 } }), V({ 10: { ...L(70), slD: 0.05 } }));
check('U15 회의 포지션엔 규칙 물타기 없음', r.trades[0].stage === 1);
// 규칙 백테스트는 그대로(office 없으면 src rule)
const b2 = bars();
const r2 = bt.simulate({ ETHUSDT: { bars: b2, fund: [], P: bt.prepare(b2, '5'), inst } }, cfg, pro, { tf: '5', from: T0 });
check('U16 office 없으면 예전 규칙 백테스트(회의 진입 없음)', r2.trades.every((x) => x.src === 'rule'));
// 도우미
check('U17 회의 주기: 회의만=오토 봉, 규칙+회의=회의 주기(1분은 5분으로)', officeEvery({ source: 'office', tf: '15' }) === 3 && officeEvery({ source: 'both', officeTf: '1', tf: '60' }) === 1 && officeEvery({ source: 'both', officeTf: '60' }) === 12);
const vs = officeVariants({ ...cfg, officeRr: 1.5 });
check('U18 비교 설정: 지금 설정과 같은 값은 뺌', vs[0].name === '지금 설정' && !vs.some((x) => x.name === '익절 거리 1.5배') && vs.some((x) => x.name === '추가 매수 끔'));
const pages = [[{ t: 5 }, { t: 6 }], [{ t: 3 }, { t: 4 }], [{ t: 1 }, { t: 2 }]];
let k = 0;
const ser = await downloadSeries(async () => pages[k++] || [], 2, 10);
check('U19 기록 거꾸로 이어 받기', JSON.stringify(ser.map((x) => x.t)) === '[2,3,4,5,6]', JSON.stringify(ser));
const g = officeGrid({ ...cfg, addMax: 2 });
check('U20 회의 설정 찾기 72가지 · 겹치지 않음 · 추가 매수는 지금 값', g.length === 72 && new Set(g.map((x) => x.name)).size === 72 && g.some((x) => x.set.addMax === 2) && g.every((x) => x.cfg.lev === cfg.lev));
const fake = [[5, 30], [9, 40], [1, 80], [7, 35], [3, 20], [2, 10], [8, 30], [6, 30], [4, 30], [0, 20], [99, 99, 5]].map(([pf, rate, nn], i) => ({ name: `s${i}`, r: { ret: -99, pf: pf / 5, rate, n: nn ?? 50 } }));
const pb = pickBest(fake, 3);
check('U21 손익비 위 3개 + 승률 1등(거래 20번 미만은 뺌)', pb.map((x) => x.name).join() === 's1,s6,s3,s2', pb.map((x) => x.name).join());
// 실제처럼: 판정 몇 개로 72가지 다 돌아감
const gr = officeGrid(cfg).map((x) => ({ ...x, r: run(bars({ 20: { h: 102.5 } }), V({ 10: L(70), 11: L(70) }), x.cfg) }));
check('U22 72가지 다 계산(확신 75%↑ · 추세 거르기는 진입 없음)', gr.every((x) => (x.set.officeMinConf === 75 || x.set.officeTrend) ? x.r.n === 0 : x.r.n === 1));
// 회의 거르기(3.6.6)
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { tr: 'up', agree: 2 }) }), { ...cfg, officeTrend: true });
check('U23 추세 같은 방향만: 추세 오름이면 롱 진입', r.n === 1);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { tr: null, agree: 4 }) }), { ...cfg, officeTrend: true });
check('U24 추세 애매하면 진입 안 함', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { tr: 'up', agree: 2 }) }), { ...cfg, officeAgree: 3 });
check('U25 보고서 3개↑만: 2개면 진입 안 함', r.n === 0);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: L(70, { agree: 3 }) }), { ...cfg, officeAgree: 3 });
check('U26 3개면 진입', r.n === 1);
// 추세 눌림 35 줄
const pr = pullRows({ ...cfg, firstPct: 20, lev: 20 });
check('U27 추세 눌림 35 줄 5개(지금·10%10배·5%20배·쉬기·쉬기+본전) · 규칙만으로 바꿈', pr.length === 5 && pr[3].set.pullWeekend && pr[3].set.pullLowVol && !pr[3].set.pullBe && pr[4].set.pullBe && pr.every((x) => x.pull && x.set.rule === 'trend35' && x.set.source === 'rule') && pr[1].set.firstPct === 10);
const po = officeOpt(cfg, pro, {}, true);
check('U28 추세 눌림은 회의 거르기·추가 매수 없이 익절 ×2', po.minConf === 0 && po.addMax === 0 && po.rr === 2 && !po.trend && !po.agree);
r = run(bars({ 20: { h: 102.5 } }), V({ 10: { side: 'long', conf: 99, slD: 0.01, mkt: null } }), { ...cfg, officeMinConf: 80, officeTrend: true });
check('U29 officeOpt(pull)로 돌리면 회의 기준 상관없이 진입', bt.simulate({ ETHUSDT: { bars: bars({ 20: { h: 102.5 } }), fund: [], P: bt.prepare(bars(), '5'), inst } }, cfg, pro, { tf: '5', from: T0, office: officeOpt({ ...cfg, officeMinConf: 80 }, pro, { ETHUSDT: V({ 10: { side: 'long', conf: 99, slD: 0.01, mkt: null } }) }, true) }).n === 1 && r.n === 0);
// 3.6.7 백테스트: 주말·잔잔 쉬기 · 본전 지키기
const PV = (x) => V({ 10: { side: 'long', conf: 99, slD: 0.01, mkt: null, ...x } });
const runP = (b, v, set) => { const c = { ...cfg, ...set }; return bt.simulate({ ETHUSDT: { bars: b, fund: [], P: bt.prepare(b, '5'), inst } }, c, pro, { tf: '5', from: T0, office: officeOpt(c, pro, { ETHUSDT: v }, true) }); };
check('U30 주말 쉬기: 주말 신호는 건너뜀', runP(bars({ 20: { h: 102.5 } }), PV({ wk: true }), { pullWeekend: true }).n === 0 && runP(bars({ 20: { h: 102.5 } }), PV({ wk: true }), {}).n === 1);
check('U31 잔잔 쉬기: ATR 0.2%면 건너뜀', runP(bars({ 20: { h: 102.5 } }), PV({ atrPct: 0.2 }), { pullLowVol: true }).n === 0 && runP(bars({ 20: { h: 102.5 } }), PV({ atrPct: 0.5 }), { pullLowVol: true }).n === 1);
// 본전 지키기: 101(1R) 닿은 뒤 99 아래로 → 끄면 손절(99), 켜면 진입가+수수료 근처
const bePath = { 15: { h: 101.1 }, 20: { l: 98.5 } };
const r0 = runP(bars(bePath), PV({}), {}), r1 = runP(bars(bePath), PV({}), { pullBe: true });
check('U32 본전 지키기: 1R 뒤 되돌아오면 손절 대신 본전', r0.trades[0].exit === 99 && r1.trades[0].exit >= 100 - 1e-9 && r1.trades[0].exit <= 100.12 + 1e-9 && r1.trades[0].pnl > r0.trades[0].pnl, `${r0.trades[0].exit} / ${r1.trades[0].exit}`);
// 3.6.9: 지금 오토가 추세 눌림 35면 '지금 설정' 줄도 추세 눌림으로 · 회의 줄은 '🏢 회의:' + 진입 방식 회의로
{
  const a2 = { ...cfg, rule: 'trend35', source: 'rule', firstPct: 10, lev: 10, pullWeekend: true, pullLowVol: true, pullBe: false };
  const L = officeVariants(a2);
  const names = L.map((x) => x.name);
  check('U33 추세 눌림 쓰는 중: 지금 설정 = 추세 눌림으로 흉내', L[0].name === '지금 설정' && L[0].pull === true);
  check('U34 회의 줄은 🏢 회의: + 쓰면 진입 방식 회의', L.filter((x) => !x.pull).every((x) => x.name.startsWith('🏢 회의:') && x.set.source === 'office') && names.includes('🏢 회의: 지금 회의 설정'));
  check('U35 지금과 같은 추세 눌림 줄은 뺌(쉬기 10%·10배)', !names.includes('📈 추세 눌림 35+ 주말·잔잔 쉬기 · 10% · 10배') && names.includes('📈 추세 눌림 35+ 쉬기 + 본전 지키기 · 10% · 10배'), names.join(' / '));
  check('U36 회의 설정 찾기도 🏢 회의: + 진입 방식 회의', officeGrid(a2).every((x) => x.name.startsWith('🏢 회의:') && x.set.source === 'office') && officeGrid(cfg).every((x) => !x.set.source));
  const L0 = officeVariants({ ...cfg, source: 'both', rule: 'rsibb' });
  check('U37 회의 쓰는 중이면 예전 그대로', !L0[0].pull && L0.filter((x) => !x.pull).every((x) => !x.name.startsWith('🏢') && !x.set.source));
}
console.log(`총 ${n}개 중 통과 ${ok}개`);
