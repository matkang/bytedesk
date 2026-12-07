// 매매 규칙 — 진입 신호(RSI 반등 + 볼린저 밴드 터치), 추세 강약, 2~4차 추가 진입, 익절·자동 손절, 시장 날씨
import { rsi, bb, ema, atr } from './ind.js';

export const COINS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT'];
export const short = (s) => s.replace(/USDT$/, '');

export const DEFAULTS = Object.freeze({
  auto: {
    tf: '5',         // 오토 모드가 판단하는 봉: '5' | '15'
    rule: 'rsibb',   // 진입 규칙: 'rsibb' RSI+밴드 반등 | 'rsibb_htf' 같은데 1시간 추세 방향만 | 'breakout' 돌파 추세 추종 | 'pullback' 추세 눌림목
    brkN: 20,        // 돌파: 최근 몇 봉의 최고·최저
    exit: 'roe',     // 청산 방식: 'roe' 익절·손절 %(증거금 대비) | 'atr' 변동성(ATR) 배수 + 1회 위험 %
    slAtr: 1.5,      // ATR 방식 손절 = 진입가 ∓ ATR × 이 값
    tpAtr: 3,        // ATR 방식 익절 = 진입가 ± ATR × 이 값
    riskPct: 1,      // ATR 방식: 손절 나면 잃는 돈 = 잔고의 이 %
    source: 'rule',  // 'rule' = RSI+밴드 진입 규칙, 'office' = 사무실 회의 판정
    follow: 'paper', // 회의 판정이 롱/숏이면 바로 자동 진입: 'off' | 'paper'(모의만) | 'all'(모의+실전)
    symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT'],
    maxSymbols: 5,   // 코인 5개 다(백테스트도 5개를 같은 잔고로 같이 돌림)
    lev: 20,          // 배율
    firstPct: 10,     // 1차 진입 증거금 = 사용 가능 잔고의 %
    tpPct: 50,        // 익절 = 증거금 대비 수익률(ROE) % (3.6.2~ 기본 50 · 평단 기준)
    slPct: 0,         // 손절 = 증거금 대비 손실률(ROE) %, 0 = 안 씀(아래 '자동 손절'만)
    maxTrades: 20,    // 이번 실행에서 최대 몇 번 매매
    hours: 12,        // 몇 시간 동안 돌릴지
    skipWeak: false,  // 추세 반대(약한) 신호 건너뛰기
    autoSl: true,     // 자동 손절
    slAfterStage: 4,  // 몇 차 진입 뒤부터 손절을 걸지
    slDistPct: 90,    // 평단 → 청산가 거리의 몇 % 지점에 손절
    rsiLow: 30,
    rsiHigh: 70,
    maxMovePct: 1,    // 신호 뒤 가격이 이만큼 넘게 움직였으면 진입하지 않음
    addMax: 3,        // 같은 방향 신호(규칙·회의)가 또 나오면 추가 매수 — 한 포지션에 최대 몇 번(0 = 안 함)
    addGapMin: 15,    // 추가 매수 사이 최소 간격(분)
    officeMinConf: 65, // 회의 첫 진입: 확신도가 이만큼은 돼야(낮은 확신 판정은 건너뜀)
    officeRr: 2,       // 회의 진입 익절 거리 = 손절 거리 × 이 배수(2 = 예전 그대로 · 낮추면 익절이 가까워져 자주 익절, 대신 한 번 수익이 작아짐)
    pullWeekend: false, // 추세 눌림 35: 주말(UTC 토·일)엔 새 진입 쉼(3.6.7~)
    pullLowVol: false,  // 추세 눌림 35: 15분봉 ATR이 가격의 0.35% 밑(너무 잔잔)이면 쉼(3.6.7~)
    pullBe: false,      // 추세 눌림 35: 손절 거리만큼 이익이 나면 손절을 진입가(+수수료)로 올림 = 본전 지키기(3.6.7~)
    officeTrend: false, // 회의 첫 진입: 1시간·15분봉 추세가 판정과 같은 방향일 때만(3.6.6~)
    officeAgree: 0,     // 회의 첫 진입: 보고서(기술·체력·이슈·심리) 이만큼 이상 같은 방향일 때만(0 = 안 봄, 3.6.6~)
    officeConfirm: 1,  // 회의 첫 진입: 같은 방향 판정이 연달아 이만큼 나와야(1 = 판정 한 번이면 진입 · 2 이상이면 반짝한 판정 거름)
    lossStreak: 3,    // 손실 브레이크: 오토가 연달아 이만큼 손실이면 새 진입을 쉼(0 = 안 씀)
    lossPauseH: 2,    // 쉬는 시간(시간)
    dayLossPct: 50,   // 하루 손실 한도(서버 실전, % 오늘 시작 잔고 · 최대 50)
    addMinConf: 75,   // 회의 추가 매수: 확신도가 이만큼은 돼야
    addConfirm: 2,    // 회의 추가 매수: 같은 방향 판정이 연달아 이만큼 나와야(한 번 더 확인)
    btcAlign: true,   // 5개 코인은 BTC 따라 움직임 → BTC 15분봉 흐름과 반대 방향 진입·추가는 안 함
    dca: [
      { stage: 2, lossPct: 25, cond: 'rsi', forcePct: 40, sizePct: 15 },
      { stage: 3, lossPct: 40, cond: 'bb', forcePct: 60, sizePct: 33 },
      { stage: 4, lossPct: 60, cond: 'bb', forcePct: 80, sizePct: 50 },
    ],
  },
  pro: {
    on: false,         // 날씨별 배율(맑음·흐림·폭풍마다 다른 배율)
    levByWeather: { clear: 30, cloudy: 20, storm: 10 },
    v: 3,
    stormOn: false,    // 폭풍 비중 줄임: 폭풍이면 1차 진입 비중을 stormFirstCut%만큼 줄임(규칙·회의 진입 모두)
    stormFirstCut: 30, // 폭풍이면 1차 진입 비중을 이만큼(%) 줄임
    addSpeed: false,   // 추가 진입 속도 조절: BTC 흐름이 포지션과 같은 방향이면 추가 매수 간격을 절반으로
    web: false,        // 거미줄 진입: 1차 진입을 webN칸으로 나눠 첫 칸만 바로, 나머지는 밀릴수록 더 좋은 가격에
    webN: 10,
    multi: true,       // 멀티 포지션: 여러 코인에 동시에 진입(끄면 한 번에 한 코인만)
    btcStrict: false,  // BTC 뚜렷할 때만: 새 진입은 BTC 15분 흐름이 같은 방향으로 뚜렷할 때만(애매하면 안 들어감) — 진입이 약 31% 줄어 기본 끔
    news: false,       // 뉴스 반영: 최근 12시간 구글 뉴스 제목(좋은·나쁜 뉴스 수)을 회의 판정 합계에 조금(×0.4) 더함 — 백테스트로 확인 못 해서 기본 끔
  },
});

// 회의 진입 설정(수동, 3.3.5~): 사무실에서 직접 연 회의로 '이 판정대로 진입'할 때 · '판정 바로 따라가기'(auto.follow)도 이 값을 씀
//   기본값 = 예전 동작 그대로(증거금·배율은 매매 화면 값, 익절·손절은 판정 거리, 확신도 제한 없음, 30분 지난 판정은 버튼 숨김)
export const MANUAL = {
  pct: 0,          // 증거금 = 사용 가능 잔고의 % (0 = 매매 화면에서 고른 %, 판정 바로 따라가기는 오토 1차 %)
  levMode: 'ui',   // 'ui' = 매매 화면 배율(따라가기는 날씨별/오토 배율) · 'weather' = 날씨별 배율(꺼져 있으면 오토 배율) · 'fixed' = 아래 배율
  lev: 20,
  exit: 'plan',    // 'plan' = 판정 손절·목표 거리 그대로 · 'roe' = 아래 익절·손절 %(증거금 대비)
  tpPct: 20,
  slPct: 10,
  minConf: 0,      // 확신도가 이보다 낮으면 진입 버튼 숨김·따라가기 안 함(0 = 제한 없음)
  maxAgeMin: 30,   // 판정이 이만큼(분) 지나면 진입 버튼 숨김
  adopt: false,    // 켜면 직접 연 회의 포지션을 오토가 이어받음(오토가 그 코인을 돌릴 때 · 추가 매수·익절/손절 관리)
};

// 서버 실전 안전장치(서버가 이 값을 따라감 — 앱만 올리면 서버도 바뀜)
export const LIMITS = { maxLev: 30 };

export function merge(saved) {
  const d = structuredClone(DEFAULTS);
  if (!saved) return { ...d, manual: { ...MANUAL } };
  return {
    manual: { ...MANUAL, ...(saved.manual || {}) },
    auto: { ...d.auto, ...(saved.auto || {}), maxSymbols: d.auto.maxSymbols, dca: (saved.auto && Array.isArray(saved.auto.dca) && saved.auto.dca.length === 3) ? saved.auto.dca : d.auto.dca },
    pro: (() => {
      const pr = { ...d.pro, ...(saved.pro || {}), levByWeather: { ...d.pro.levByWeather, ...((saved.pro || {}).levByWeather || {}) } };
      // 맑음 기본 배율 25 → 30(한 번만: 예전 기본값 그대로 쓰던 경우만)
      if (!(saved.pro && saved.pro.v)) { if (pr.levByWeather.clear === 25) pr.levByWeather.clear = 30; pr.v = 2; }
      // 3.3.0: 폭풍 비중 줄임이 따로 켜고 끄는 기능이 됨 — 예전엔 프로 모드를 켜면 같이 켜졌으니 그대로 이어감
      if (!saved.pro || saved.pro.stormOn === undefined) pr.stormOn = !!(saved.pro && saved.pro.on);
      pr.v = 3;
      pr.webN = Math.min(20, Math.max(2, Math.round(Number(pr.webN) || 10)));
      return pr;
    })(),
  };
}

export const RULES = {
  rsibb: { name: 'RSI+밴드 반등', desc: 'RSI가 과매도/과매수에서 돌아서고 볼린저 밴드에 닿았을 때 반대로' },
  rsibb_htf: { name: 'RSI+밴드 + 1시간 추세', desc: '위와 같은데 1시간봉 큰 흐름(EMA200) 방향일 때만' },
  breakout: { name: '돌파 추세 추종', desc: '최근 N봉 최고가를 넘으면 롱, 최저가를 깨면 숏 — 1시간봉 큰 흐름 방향만' },
  pullback: { name: '추세 눌림목', desc: '1시간봉 큰 흐름이 위면 RSI가 40 밑에서 올라올 때 롱(아래면 60 위에서 내려올 때 숏)' },
  trend35: { name: '추세 눌림 35', desc: '1시간봉·15분봉 추세가 같은 방향인데 5분봉 RSI가 35 밑(내림 추세면 65 위)으로 눌리면 추세 방향으로 · 손절 15분봉 ATR×2 · 익절 ×4(손절 거리의 2배) · 물타기·추가 매수 없음 · 봉 설정과 상관없이 5분마다 판단' },
};
export const needsHtf = (cfg) => !['rsibb', 'trend35'].includes(cfg.rule || 'rsibb');
// '추세 눌림 35'는 봉 설정과 상관없이 5분봉으로 판단
export const ruleTf = (cfg) => ((cfg.rule || 'rsibb') === 'trend35' ? '5' : (cfg.tf || '5'));
// 추세 눌림 35(3.6.6~): b5 = 5분봉, b15·b60 = 닫힌 15분·1시간봉 → { side, strength, price, plan: { sl, tp } } 또는 null
//   176일 백테스트(5코인): 손익비 1.12 · 승률 41% · 옆걸음·오름·폭락 세 구간 모두 플러스(회의 판정은 옆걸음에서 늘 마이너스)
export const PULL = { rsi: 35, slAtr: 2, rr: 2, minAtrPct: 0.35, beR: 1, beFee: 0.0012 };
// 주말(바이비트 시각 UTC 토·일 = 한국 토 오전 9시 ~ 월 오전 9시)
export const isWeekend = (t) => { const d = new Date(t).getUTCDay(); return d === 0 || d === 6; };
// opt(3.6.7~, 기본 끔): weekend = 주말엔 쉼 · lowVol = 15분봉 ATR이 가격의 0.35% 밑이면 쉼
//   백테스트(176일·5코인): 손익비 1.13 → 주말 쉬기 1.27 → 둘 다 1.38(옆걸음·오름·폭락 1.21·1.56·1.35)
export function pullSignal(b5, b15, b60, opt = {}) {
  if (!b5 || b5.length < 30 || !b15 || b15.length < 60 || !b60 || b60.length < 60) return null;
  const t60 = trendDir(b60);
  const t15 = trendDir(b15);
  if (!t60 || t60 !== t15) return null;
  const r = rsi(b5.map((b) => b.c), 14);
  const rv = r[r.length - 1];
  const side = t60 === 'up' && rv < PULL.rsi ? 'long' : t60 === 'down' && rv > 100 - PULL.rsi ? 'short' : null;
  if (!side) return null;
  const a = atr(b15, 14);
  const A = a[a.length - 1];
  const px = b5[b5.length - 1].c;
  if (!(A > 0) || !(px > 0)) return null;
  if (opt.weekend && isWeekend(b5[b5.length - 1].t + 300e3)) return null;
  if (opt.lowVol && (A / px) * 100 < PULL.minAtrPct) return null;
  const dir = side === 'long' ? 1 : -1;
  return { side, strength: 'strong', price: px, rsi: rv, atrPct: (A / px) * 100, plan: { slD: (PULL.slAtr * A) / px, sl: px - dir * PULL.slAtr * A, tp: px + dir * PULL.slAtr * A * PULL.rr } };
}

// 지표 한 번에 계산 — 오토 모드와 백테스트가 같이 씀
export function indicators(bars) {
  const c = bars.map((b) => b.c);
  return { c, r: rsi(c, 14), band: bb(c, 20, 2), band25: bb(c, 20, 2.5), e200: ema(c, Math.min(200, bars.length - 1)), atr: atr(bars, 14) };
}

// i번째 봉이 닫혔을 때 진입 신호. htf = 1시간봉 큰 흐름('up'|'down'|null)
export function ruleSignal(bars, I, i, cfg, htf = null) {
  const rule = cfg.rule || 'rsibb';
  const { c, r, band, e200 } = I;
  const trendUp = c[i] > e200[i];
  const big = htf || (trendUp ? 'up' : 'down');
  if (rule === 'rsibb' || rule === 'rsibb_htf') {
    if (i < 3) return null;
    // 롱: RSI가 과매도에서 위로 돌아섬 + 최근 3봉 안에 아래 밴드 터치
    const touchedLo = [0, 1, 2].some((k) => bars[i - k].l <= band.lo[i - k]);
    const touchedUp = [0, 1, 2].some((k) => bars[i - k].h >= band.up[i - k]);
    let sig = null;
    if (r[i - 1] < cfg.rsiLow && r[i] >= cfg.rsiLow && touchedLo) sig = { side: 'long', strength: trendUp ? 'strong' : 'weak' };
    else if (r[i - 1] > cfg.rsiHigh && r[i] <= cfg.rsiHigh && touchedUp) sig = { side: 'short', strength: trendUp ? 'weak' : 'strong' };
    if (sig && rule === 'rsibb_htf' && (sig.side === 'long') !== (big === 'up')) return null;
    return sig;
  }
  if (rule === 'breakout') {
    const n = cfg.brkN || 20;
    if (i < n + 2) return null;
    let hi = -Infinity; let lo = Infinity; let phi = -Infinity; let plo = Infinity;
    for (let k = i - n; k < i; k += 1) { hi = Math.max(hi, bars[k].h); lo = Math.min(lo, bars[k].l); }
    for (let k = i - n - 1; k < i - 1; k += 1) { phi = Math.max(phi, bars[k].h); plo = Math.min(plo, bars[k].l); }
    if (big === 'up' && c[i] > hi && c[i - 1] <= phi) return { side: 'long', strength: 'strong' };
    if (big === 'down' && c[i] < lo && c[i - 1] >= plo) return { side: 'short', strength: 'strong' };
    return null;
  }
  if (rule === 'pullback') {
    if (i < 2) return null;
    if (big === 'up' && r[i - 1] < 40 && r[i] >= 40) return { side: 'long', strength: 'strong' };
    if (big === 'down' && r[i - 1] > 60 && r[i] <= 60) return { side: 'short', strength: 'strong' };
  }
  return null;
}

// 1시간봉(닫힌 봉) → 큰 흐름
// 시장(BTC) 흐름: 15분봉 EMA20·EMA50 — 뚜렷이 오르면 'up', 내리면 'down', 애매하면 null(둘 다 허용)
// 추세 방향(회의 거르기 '추세 같은 방향만'): EMA20 > EMA50 이고 EMA20이 3봉 전보다 오르면 'up', 반대면 'down', 아니면 null
export function trendDir(bars) {
  if (!bars || bars.length < 60) return null;
  const c = bars.map((b) => b.c);
  const e20 = ema(c, 20);
  const e50 = ema(c, 50);
  const i = c.length - 1;
  if (e20[i] > e50[i] && e20[i] > e20[i - 3]) return 'up';
  if (e20[i] < e50[i] && e20[i] < e20[i - 3]) return 'down';
  return null;
}
// 회의 판정과 같은 방향인 보고서 수(기술·시장 체력·이슈·심리 4개 중)
export function officeAgree(m) {
  if (!m || !m.steps || m.final === 'flat') return 0;
  const tag = m.final === 'long' ? 'LONG' : 'SHORT';
  return m.steps.filter((x) => ['tech', 'fund', 'issue', 'mood'].includes(x.id) && x.tag === tag).length;
}
export function marketTrend(bars) {
  if (!bars || bars.length < 60) return null;
  const c = bars.map((b) => b.c);
  const e20 = ema(c, 20);
  const e50 = ema(c, 50);
  const i = c.length - 1;
  const slope = e20[i] - e20[i - 3];
  if (c[i] > e50[i] && e20[i] > e50[i] && slope > 0) return 'up';
  if (c[i] < e50[i] && e20[i] < e50[i] && slope < 0) return 'down';
  return null;
}

export function htfTrend(bars1h) {
  if (!bars1h || bars1h.length < 50) return null;
  const c = bars1h.map((b) => b.c);
  const e = ema(c, Math.min(200, c.length - 1));
  const i = c.length - 1;
  return c[i] > e[i] ? 'up' : 'down';
}

// ATR 방식 청산가
export function atrExits(px, side, a, cfg) {
  const d = side === 'long' ? 1 : -1;
  return { sl: px - d * cfg.slAtr * a, tp: px + d * cfg.tpAtr * a };
}

// bars: 닫힌 봉만(오래된 → 최신) — 5분봉 또는 15분봉
export function analyze(bars, cfg = DEFAULTS.auto, htf = null) {
  if (!bars || bars.length < 60) return null;
  const I = indicators(bars);
  const { c, r, band, band25, e200 } = I;
  const i = bars.length - 1;
  const last = bars[i];
  const trendUp = c[i] > e200[i];
  const signal = ruleSignal(bars, I, i, cfg, htf);
  if (signal) Object.assign(signal, { price: last.c, at: last.t, rsi: r[i] });
  return {
    t: last.t,
    price: last.c,
    rsi: r[i],
    bbUp: band.up[i],
    bbLo: band.lo[i],
    bbMid: band.mid[i],
    bb25Up: band25.up[i],
    bb25Lo: band25.lo[i],
    ema200: e200[i],
    trend: trendUp ? 'up' : 'down',
    atr: I.atr[i],
    htf,
    signal,
    weather: weather(bars),
  };
}

// 시장 날씨: ATR/가격(변동성)이 최근 이력에서 어느 위치인지 — 맑음(<50%) · 흐림(50~80%) · 폭풍(>80%)
export function weather(bars) {
  if (!bars || bars.length < 60) return { tier: 'cloudy', pctile: null };
  const a = atr(bars, 14);
  const v = a.map((x, i) => x / bars[i].c).filter((x) => Number.isFinite(x));
  const cur = v[v.length - 1];
  const sorted = [...v].sort((x, y) => x - y);
  let lo = 0;
  while (lo < sorted.length && sorted[lo] < cur) lo += 1;
  const p = lo / sorted.length;
  return { tier: p < 0.5 ? 'clear' : p < 0.8 ? 'cloudy' : 'storm', pctile: p, vol: cur };
}

export const WEATHER = {
  clear: { icon: '☀️', name: '맑음', desc: '변동성 낮음' },
  cloudy: { icon: '⛅', name: '흐림', desc: '변동성 보통' },
  storm: { icon: '⛈️', name: '폭풍', desc: '변동성 큼' },
};

// 폭풍 비중 줄임: 이번 1차 진입 비중(%) — 폭풍이고 켜져 있으면 줄임(예전 pro.on 때와 같은 곳: engine.open0·앱 백테스트. '규칙+회의'의 회의 진입은 그대로)
export function firstPctFor(pct, tier, pro) {
  return pro && pro.stormOn && tier === 'storm' ? pct * (1 - (Number(pro.stormFirstCut) || 0) / 100) : pct;
}

// 거미줄 진입 계획: 1차 수량을 n칸으로 나눔(한 칸도 최소 주문 수량 이상이어야 — 모자라면 칸 수를 줄이고, 2칸 못 되면 null)
//   gap = 칸 사이 가격 간격 = (손절까지 거리 × 0.5) ÷ (칸 수 − 1). 손절이 없으면 5분봉 ATR × 1.5를 손절 거리로 봄
export function webPlan({ qty, price, n, inst, slDist }) {
  const step = Number(inst.step);
  const minQty = Math.max(inst.minQty, Math.ceil((inst.minNotional / price) / step - 1e-9) * step);
  let k = Math.min(Math.max(2, Math.round(n)), Math.floor(qty / minQty + 1e-9));
  if (k < 2 || !(slDist > 0)) return null;
  const slice = Math.floor(qty / k / step + 1e-9) * step;
  if (slice < minQty) return null;
  return { n: k, slice, gap: (slDist * 0.5) / (k - 1) };
}
// 거미줄: 지금 가격이면 모두 몇 칸이 채워져 있어야 하는지(첫 칸 포함, 밀린 만큼 · 5분 뒤엔 평단에 유리하면 전부)
export function webWant(w, side, px, avg, now = Date.now()) {
  const dir = side === 'long' ? 1 : -1;
  const reached = Math.min(w.n, 1 + Math.floor(Math.max(0, dir * (w.first - px)) / w.gap + 1e-9));
  if (now - w.at >= 5 * 60e3 && avg && (side === 'long' ? px < avg : px > avg)) return w.n;
  return reached;
}

// 진입 크기
export function entryPlan({ available, price, lev, pct, inst }) {
  const margin = available * pct / 100;
  const raw = (margin * lev) / price;
  const step = Number(inst.step);
  let qty = Math.floor(raw / step + 1e-9) * step;
  const minQty = Math.max(inst.minQty, Math.ceil((inst.minNotional / price) / step - 1e-9) * step);
  const tooSmall = qty < minQty;
  if (qty > inst.maxQty) qty = Math.floor(inst.maxQty / step) * step;
  // margin = 목표(잔고 × %) · used = 실제 주문 수량 기준 증거금(최소 단위로 내림해서 목표보다 작을 수 있음 — 기록·안내엔 이걸 씀)
  return { margin, used: (qty * price) / lev, qty, minQty, tooSmall, notional: qty * price };
}

export function tpPrice(avg, side, lev, tpPct) {
  const move = tpPct / 100 / lev;
  return side === 'long' ? avg * (1 + move) : avg * (1 - move);
}

// 증거금 대비 손실률로 정한 손절가
export function fixedSlPrice(avg, side, lev, slPct) {
  const move = slPct / 100 / lev;
  return side === 'long' ? avg * (1 - move) : avg * (1 + move);
}

export function autoSlPrice(avg, liq, distPct) {
  if (!liq || !avg) return 0;
  return avg + (liq - avg) * (distPct / 100);
}

// 증거금 대비 손실률(%) — 양수 = 손실
export function lossPct(pos) {
  if (!pos || !pos.im) return 0;
  return Math.max(0, (-pos.upl / pos.im) * 100);
}

// 다음 추가 진입이 필요한가
export function dcaDue(pos, stageDone, a, cfg) {
  const next = cfg.dca.find((d) => d.stage === stageDone + 1);
  if (!next || !a) return null;
  const loss = lossPct(pos);
  if (loss >= next.forcePct) return { ...next, why: `손실 ${loss.toFixed(0)}% — 강제 추가` };
  if (loss < next.lossPct) return null;
  const long = pos.side === 'long';
  const ok = next.cond === 'rsi'
    ? (long ? a.rsi < 35 : a.rsi > 65)
    : (long ? a.price < a.bb25Lo : a.price > a.bb25Up);
  return ok ? { ...next, why: `손실 ${loss.toFixed(0)}% + ${next.cond === 'rsi' ? 'RSI' : '밴드 이탈'}` } : null;
}

// 사무실 직원 말풍선
export function staffLines(sym, a) {
  if (!a) return { chart: `${short(sym)} 데이터 모으는 중…`, risk: '', trend: '' };
  const w = WEATHER[a.weather.tier];
  const rsiTxt = a.rsi < 30 ? '과매도 구간' : a.rsi > 70 ? '과매수 구간' : a.rsi < 45 ? '약간 눌림' : a.rsi > 55 ? '약간 강세' : '중립';
  const pos = a.price < a.bbLo ? '밴드 아래로 이탈' : a.price > a.bbUp ? '밴드 위로 돌파' : a.price < a.bbMid ? '밴드 중간선 아래' : '밴드 중간선 위';
  return {
    chart: `${short(sym)} RSI ${a.rsi.toFixed(0)} · ${rsiTxt}`,
    trend: `${short(sym)} ${a.trend === 'up' ? '장기선 위 — 상승 흐름' : '장기선 아래 — 하락 흐름'}, ${pos}`,
    risk: `${short(sym)} 날씨 ${w.icon} ${w.name} — ${w.desc}`,
    signal: a.signal ? `${short(sym)} ${a.signal.side === 'long' ? '롱' : '숏'} 신호! (${a.signal.strength === 'strong' ? '강함' : '약함'})` : null,
  };
}

// 몇 번째 진입인지(화면 'N차'): 처음 진입 = 1차, 물타기(stage)·같은 방향 추가 매수(adds)마다 +1 — 거미줄 칸 채움은 1차를 나눠 넣는 거라 안 셈
export const entryNo = (t) => (Number(t && t.stage) || 1) + (Number(t && t.adds) || 0);
