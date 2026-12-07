// 회의 진입 백테스트용 — 과거 봉으로 회의 판정(analysis.meeting)을 그대로 다시 열어 봄
//   오토가 회의를 여는 때(회의 주기)마다 그때까지 닫힌 봉만 써서 판정 → 코인별로 5분봉 자리마다 { side, conf, slD, mkt } 또는 null
//   과거 자료가 없는 것: 뉴스(프로 '뉴스 반영')는 빼고 판정. OI·롱숏 비율은 1시간 기록, 공포·탐욕은 하루 기록으로.
import { meeting } from './analysis.js';
import { marketTrend, officeAgree, trendDir, pullSignal, PULL, isWeekend } from './strategy.js';

const M5 = 300e3;

// 시각 T까지 닫힌 봉 n개(ptr로 앞에서부터 이어 찾기)
function upto(bars, ms, T, n, ptr) {
  let i = ptr.i;
  while (i + 1 < bars.length && bars[i + 1].t + ms <= T) i += 1;
  ptr.i = i;
  if (i < 0 || bars[i].t + ms > T) return [];
  return bars.slice(Math.max(0, i - n + 1), i + 1);
}
// 시각 T 전에 찍힌 기록 n개
function before(arr, T, n, ptr) {
  if (!arr || !arr.length) return [];
  let i = ptr.i;
  while (i + 1 < arr.length && arr[i + 1].t <= T) i += 1;
  ptr.i = i;
  return i < 0 ? [] : arr.slice(Math.max(0, i - n + 1), i + 1);
}

// 회의 주기(5분봉 몇 개마다): 회의만 = 오토 봉(tf), 규칙+회의 = 회의 주기(officeTf) · 1분은 5분으로(과거 1분 판정은 5분봉이 같아 거의 같음)
export function officeEvery(cfg) {
  const tf = (cfg.source || 'rule') === 'both' ? (cfg.officeTf || '15') : (cfg.tf || '5');
  return Math.max(1, Math.round(({ 1: 60e3, 5: M5, 15: 900e3, 60: 3600e3 }[tf] || M5) / M5));
}

// raw: { sym: { k5, k15, k60, oi, ls, fr } } · BTC 15분 흐름은 raw.BTCUSDT 또는 btc15(따로 받은 BTC 15분봉)
// from: 이 시각부터 판정(그 앞은 지표 준비) · fng: [{ t(하루 시작), value, label }]
// 돌려줌: { sym: Array(k5 길이) } — 판정한 자리에만 값, 관망·판정 없음은 null, 판정 안 한 자리는 undefined
export async function officeVerdicts(raw, cfg, { from = 0, btc15 = null, fng = null, every = officeEvery(cfg), onProg = () => {}, pause = null } = {}) {
  const out = {};
  const syms = Object.keys(raw);
  const B15 = btc15 || (raw.BTCUSDT && raw.BTCUSDT.k15) || null;
  const total = syms.reduce((a, s) => a + Math.ceil(raw[s].k5.filter((b) => b.t >= from).length / every), 0) || 1;
  let done = 0;
  for (const sym of syms) {
    const d = raw[sym];
    const arr = new Array(d.k5.length);
    const p15 = { i: -1 }; const p60 = { i: -1 }; const pb = { i: -1 }; const po = { i: -1 }; const pl = { i: -1 }; const pf = { i: -1 }; const pg = { i: -1 };
    for (let i = 299; i < d.k5.length; i += 1) {
      const b = d.k5[i];
      if (b.t < from) continue;
      const T = b.t + M5; // 이 5분봉이 닫힌 때
      if (Math.round(T / M5) % every) continue; // 회의 주기에 맞는 때만(오토처럼 봉이 닫힐 때)
      const b5 = d.k5.slice(i - 299, i + 1);
      const b15 = upto(d.k15, 900e3, T, 299, p15);
      const b60 = upto(d.k60, 3600e3, T, 299, p60);
      const day = d.k5.slice(Math.max(0, i - 287), i + 1);
      const fr = before(d.fr, T, 1, pf)[0];
      const ticker = {
        last: b.c, funding: fr ? fr.rate : NaN,
        high24: Math.max(...day.map((x) => x.h)), low24: Math.min(...day.map((x) => x.l)),
        pct: (b.c / day[0].o - 1) * 100, turnover: day.reduce((a, x) => a + (x.to || 0), 0),
      };
      const g = fng ? before(fng, T, 1, pg)[0] : null;
      let m = null;
      try { m = meeting(sym, { b5, b15, b60, oi: before(d.oi, T, 25, po), ratio: before(d.ls, T, 24, pl), fng: g || null, ticker }, cfg); } catch { m = null; }
      if (m && m.final !== 'flat' && m.plan && m.plan.entry > 0) {
        const bt = B15 ? (sym === 'BTCUSDT' ? b15 : upto(B15, 900e3, T, 299, pb)) : null;
        const t60 = trendDir(b60); const t15 = trendDir(b15);
        arr[i] = { side: m.final, conf: m.conf, slD: Math.abs(m.plan.sl / m.plan.entry - 1), mkt: bt ? marketTrend(bt) : null, agree: officeAgree(m), tr: t60 && t60 === t15 ? t60 : null };
      } else arr[i] = null;
      done += 1;
      if (done % 300 === 0) { onProg(done / total); if (pause) await pause(); }
    }
    out[sym] = arr;
  }
  onProg(1);
  return out;
}

// 1시간 기록(OI·롱숏 비율) 거꾸로 받아 모으기: get(endTime) → 오래된 → 최신 목록
export async function downloadSeries(get, from, to) {
  const out = new Map();
  let cursor = to;
  for (let guard = 0; guard < 80 && cursor >= from; guard += 1) {
    const list = await get(cursor);
    if (!list.length) break;
    for (const x of list) if (x.t >= from && x.t <= to) out.set(x.t, x);
    const oldest = list[0].t;
    if (oldest >= cursor || oldest <= from) break; // 더 앞 기록이 없음
    cursor = oldest - 1;
  }
  return [...out.values()].sort((a, b) => a.t - b.t);
}

// 추세 눌림 35 판정(회의 대신): 5분봉마다 strategy.pullSignal 그대로 → { side, conf, slD, mkt } — 회의 판정 배열과 같은 모양
export async function pullVerdicts(raw, { from = 0, btc15 = null, onProg = () => {}, pause = null } = {}) {
  const out = {};
  const B15 = btc15 || (raw.BTCUSDT && raw.BTCUSDT.k15) || null;
  for (const sym of Object.keys(raw)) {
    const d = raw[sym];
    const arr = new Array(d.k5.length);
    const p15 = { i: -1 }; const p60 = { i: -1 }; const pb = { i: -1 };
    for (let i = 299; i < d.k5.length; i += 1) {
      const b = d.k5[i];
      if (b.t < from) continue;
      const T = b.t + M5;
      const b15 = upto(d.k15, 900e3, T, 200, p15);
      const bt = B15 ? (sym === 'BTCUSDT' ? b15 : upto(B15, 900e3, T, 200, pb)) : null; // 앞에서부터 이어 찾기(매 봉)
      const sig = pullSignal(d.k5.slice(i - 299, i + 1), b15, upto(d.k60, 3600e3, T, 200, p60));
      if (!sig) { arr[i] = null; continue; }
      const wk = isWeekend(T);
      arr[i] = { side: sig.side, conf: 99, slD: sig.plan.slD, mkt: bt ? marketTrend(bt) : null, wk, atrPct: sig.atrPct };
      if (pause && i % 3000 === 0) { onProg(i / d.k5.length); await pause(); }
    }
    out[sym] = arr;
  }
  return out;
}

// 회의 설정 비교(판정은 한 번만 계산 — 진입 기준·추가 매수·익절 거리만 바꿔 봄)
//   set = 오토 설정에 넣을 값(이 설정 쓰기) · pull = 회의 대신 '추세 눌림 35' 진입 규칙
export function officeVariants(a) {
  const cur = { officeMinConf: a.officeMinConf ?? 65, officeConfirm: a.officeConfirm ?? 1, officeRr: a.officeRr ?? 2, addMax: Number.isFinite(a.addMax) ? a.addMax : 3, btcAlign: a.btcAlign !== false, officeTrend: !!a.officeTrend, officeAgree: Number(a.officeAgree) || 0 };
  const list = [
    { name: '지금 설정', set: {} },
    { name: '추가 매수 끔', set: { addMax: 0 }, desc: '회의 추가 매수 없이 첫 진입만' },
    { name: '확신도 75%↑만', set: { officeMinConf: 75 }, desc: '확신도 75% 넘는 판정만 진입' },
    { name: '2번 연속 같은 판정', set: { officeConfirm: 2 }, desc: '같은 방향 판정이 두 번 연달아 나와야 진입' },
    { name: '익절 거리 1.5배', set: { officeRr: 1.5 }, desc: '익절 = 손절 거리 × 1.5(가까운 익절)' },
    { name: '익절 거리 3배', set: { officeRr: 3 }, desc: '익절 = 손절 거리 × 3(먼 익절)' },
    { name: cur.btcAlign ? 'BTC 흐름 안 봄' : 'BTC 흐름 따라', set: { btcAlign: !cur.btcAlign }, desc: cur.btcAlign ? 'BTC 15분 흐름과 반대여도 진입' : 'BTC 15분 흐름과 반대면 건너뜀' },
    { name: '추세 같은 방향만', set: { officeTrend: true }, desc: '1시간·15분 추세가 판정과 같은 방향일 때만 진입' },
    { name: '추세 + 보고서 3개↑', set: { officeTrend: true, officeAgree: 3 }, desc: '추세가 같은 방향이고 보고서 3개 이상이 같은 방향일 때만 진입' },
  ];
  // 지금 오토가 '추세 눌림 35'(규칙)이면 '지금 설정' 줄도 추세 눌림으로 흉내 내고(3.6.9~ — 예전엔 회의로 흉내 내 엉뚱한 숫자),
  //   회의 줄은 '🏢 회의:'를 붙여 회의로 바꿨을 때를 보여 줌 · 지금과 똑같은 추세 눌림 줄은 뺌
  const pullNow = usesPull(a);
  const office = list.filter((v) => v.name !== '지금 설정' && (pullNow || Object.entries(v.set).some(([k, x]) => cur[k] !== x)))
    .map((v) => (pullNow ? { ...v, name: `🏢 회의: ${v.name}`, set: { ...v.set, source: 'office' } } : v)).map((v) => ({ ...v, cfg: { ...a, ...v.set } }));
  const now = pullNow ? { name: '지금 설정', set: {}, pull: true, cfg: { ...a } } : { name: '지금 설정', set: {}, cfg: { ...a } };
  if (pullNow) office.unshift({ name: '🏢 회의: 지금 회의 설정', set: { source: 'office' }, desc: '진입 방식을 회의 판정으로 바꾸고 지금 회의 설정 그대로', cfg: { ...a, source: 'office' } });
  const pulls = pullRows(a).filter((v) => !(pullNow && Object.entries(v.set).every(([k, x]) => (k === 'source' ? a.source !== 'office' : a[k] === x))));
  return [now, ...office, ...pulls];
}
// 지금 오토 설정이 '추세 눌림 35' 규칙으로 진입하는지(회의만 모드가 아니고 규칙이 trend35)
export const usesPull = (a) => (a.rule || 'rsibb') === 'trend35' && (a.source || 'rule') !== 'office';
// '추세 눌림 35'(회의 대신 진입 규칙) — 지금 1차·배율 + 작게 2가지
export function pullRows(a) {
  const d = `회의 대신 진입 규칙 '추세 눌림 35': 1시간·15분 추세가 같은 방향인데 5분 RSI가 ${PULL.rsi} 밑(내림이면 ${100 - PULL.rsi} 위)으로 눌리면 추세 방향 · 손절 15분 ATR×${PULL.slAtr} · 익절 = 손절 거리×${PULL.rr} · 추가 매수 없음`;
  const base = { rule: 'trend35', source: 'rule', pullWeekend: false, pullLowVol: false, pullBe: false };
  const plus = { ...base, pullWeekend: true, pullLowVol: true };
  const rows = [{ name: '📈 추세 눌림 35', set: { ...base }, desc: `${d} · 1차·배율은 지금 설정` }];
  if (!(a.firstPct === 10 && a.lev === 10)) rows.push({ name: '📈 추세 눌림 35 · 1차 10% · 10배', set: { ...base, firstPct: 10, lev: 10 }, desc: `${d} · 1차 10% · 10배(낙폭 작게)` });
  if (!(a.firstPct === 5 && a.lev === 20)) rows.push({ name: '📈 추세 눌림 35 · 1차 5% · 20배', set: { ...base, firstPct: 5, lev: 20 }, desc: `${d} · 1차 5% · 20배(낙폭 작게)` });
  rows.push({ name: '📈 추세 눌림 35+ 주말·잔잔 쉬기 · 10% · 10배', set: { ...plus, firstPct: 10, lev: 10 }, desc: `${d} · 주말(한국 토 9시~월 9시)과 너무 잔잔할 때(15분 ATR < 가격의 ${PULL.minAtrPct}%)는 쉼 · 1차 10% · 10배` });
  rows.push({ name: '📈 추세 눌림 35+ 쉬기 + 본전 지키기 · 10% · 10배', set: { ...plus, pullBe: true, firstPct: 10, lev: 10 }, desc: `${d} · 주말·잔잔할 때 쉼 + 손절 거리만큼 이익이 나면 손절을 진입가로(승률↑) · 1차 10% · 10배` });
  return rows.map((v) => ({ ...v, pull: true, cfg: { ...a, ...v.set } }));
}

// 오토 설정 → simulate의 office 옵션(추세 눌림 줄은 회의 거르기·추가 매수 없이 손절 거리×2 익절)
export function officeOpt(cfg, pro, v, pull = false) {
  if (pull) return { v, minConf: 0, confirm: 1, rr: PULL.rr, btcAlign: cfg.btcAlign !== false, strict: !!(pro && pro.btcStrict), trend: false, agree: 0, addMax: 0, addGap: 3, addMinConf: 100, addConfirm: 9, addSpeed: false,
    weekend: !!cfg.pullWeekend, minAtr: cfg.pullLowVol ? PULL.minAtrPct : 0, be: cfg.pullBe ? PULL.beR : 0 };
  return {
    v, minConf: cfg.officeMinConf ?? 65, confirm: Math.max(1, cfg.officeConfirm ?? 1), rr: Number(cfg.officeRr) || 2,
    btcAlign: cfg.btcAlign !== false, strict: !!(pro && pro.btcStrict), trend: !!cfg.officeTrend, agree: Number(cfg.officeAgree) || 0,
    addMax: Number.isFinite(cfg.addMax) ? cfg.addMax : 3, addGap: Math.max(1, Math.round((cfg.addGapMin ?? 15) / 5)),
    addMinConf: cfg.addMinConf ?? 75, addConfirm: Math.max(1, cfg.addConfirm ?? 2), addSpeed: !!(pro && pro.addSpeed),
  };
}

// 회의 설정 찾기: 확신도 · 연속 판정 · 익절 거리 · 추가 매수 · 회의 거르기(추세·보고서)를 섞은 72가지(판정은 한 번만 계산)
export const FILTERS = [['', {}, '거르기 없음'], ['추세', { officeTrend: true, officeAgree: 0 }, '1시간·15분 추세 같은 방향만'], ['추세+보고서3', { officeTrend: true, officeAgree: 3 }, '추세 같은 방향 + 보고서 3개↑']];
export function officeGrid(a) {
  const addN = Number.isFinite(a.addMax) && a.addMax > 0 ? a.addMax : 3;
  const out = [];
  for (const mc of [65, 75]) for (const oc of [1, 2]) for (const rr of [1.5, 2, 3]) for (const am of [0, addN]) for (const [fk, fs, fd] of FILTERS) {
    const set = { officeMinConf: mc, officeConfirm: oc, officeRr: rr, addMax: am, officeTrend: false, officeAgree: 0, ...fs, ...(usesPull(a) ? { source: 'office' } : {}) };
    out.push({ name: `${usesPull(a) ? '🏢 회의: ' : ''}확신 ${mc}%↑ · ${oc}번 · 익절×${rr} · 추가 ${am ? `${am}번` : '끔'}${fk ? ` · ${fk}` : ''}`, set, desc: `확신도 ${mc}% 이상 · 같은 방향 판정 ${oc}번 연속 · 익절 = 손절 거리 × ${rr} · 회의 추가 매수 ${am ? `최대 ${am}번` : '안 함'} · ${fd}`, cfg: { ...a, ...set } });
  }
  return out;
}
// 찾은 결과 고르기: 손익비(총이익÷총손실) 위 n개 + 승률 1등 — 거래 20번 미만은 뺌(운). 수익률은 잔고가 바닥나면 다 -99%로 같아져서 손익비로 줄 세움
const pfOf = (r) => (Number.isFinite(r.pf) ? r.pf : 99);
export function pickBest(runs, n = 8) {
  const ok = runs.filter((x) => x.r.n >= 20);
  const pool = ok.length ? ok : runs;
  const top = [...pool].sort((x, y) => pfOf(y.r) - pfOf(x.r) || y.r.ret - x.r.ret).slice(0, n);
  const bestRate = [...pool].sort((x, y) => y.r.rate - x.r.rate || pfOf(y.r) - pfOf(x.r))[0];
  if (bestRate && !top.includes(bestRate)) top.push(bestRate);
  return top;
}
