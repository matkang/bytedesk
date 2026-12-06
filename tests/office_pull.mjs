// 회의 판정 '추세 눌림'(3.2.0) 단위 테스트 — node office_pull.mjs
import { meeting, trendOf, PULL } from '../js/analysis.js';
import { atr } from '../js/ind.js';

let pass = 0, total = 0;
const check = (name, ok, info = '') => { total++; if (ok) pass++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` — ${info}`}`); };

// 방향 dir(+1 오름 / -1 내림)으로 꾸준히 가는 봉 n개, 끝 k개는 반대로(눌림)
function bars(n, ms, dir, pullK = 0, start = 100) {
  const out = [];
  let p = start;
  const t0 = Date.UTC(2026, 10, 1);
  for (let i = 0; i < n; i++) {
    const back = i >= n - pullK;
    const step = back ? -dir * 0.004 : dir * 0.0015 * (1 + 0.3 * Math.sin(i));
    const o = p;
    p = p * (1 + step);
    out.push({ t: t0 + i * ms, o, h: Math.max(o, p) * 1.0008, l: Math.min(o, p) * 0.9992, c: p, v: 100 + (i % 5) });
  }
  return out;
}
const flat = (n, ms) => { const t0 = Date.UTC(2026, 10, 1); return Array.from({ length: n }, (_, i) => { const p = 100 * (1 + 0.003 * Math.sin(i / 3)); return { t: t0 + i * ms, o: p, h: p * 1.001, l: p * 0.999, c: p, v: 100 }; }); };
const cfg = { lev: 20 };
const run = (b5, b15, b60) => meeting('BTCUSDT', { b5, b15, b60, oi: null, ratio: null, fng: null, ticker: { last: b5[b5.length - 1].c } }, cfg);

// P1 오름 추세 + 5분봉 깊은 눌림 → 롱
{
  const m = run(bars(300, 300e3, 1, 12), bars(299, 900e3, 1), bars(299, 3600e3, 1));
  check('P1 두 추세 위 + 5분봉 눌림 → 롱', m && m.final === 'long', m && m.final);
  check('P2 확신도 70~92%', m && m.conf >= 70 && m.conf <= 92, m && m.conf);
  const b15 = bars(299, 900e3, 1);
  const a = atr(b15, 14)[298];
  const d = m && m.plan ? m.plan.entry - m.plan.sl : 0;
  check('P3 손절 = 15분봉 ATR×2', m && Math.abs(d - a * PULL.slAtr) / (a * PULL.slAtr) < 1e-6, `${d} vs ${a * 2}`);
  check('P4 목표 = 손절 거리×2', m && Math.abs((m.plan.tp - m.plan.entry) - d * PULL.rr) < 1e-9, JSON.stringify(m && m.plan));
}
// P5 내림 추세 + 5분봉 반등 → 숏
{
  const m = run(bars(300, 300e3, -1, 12), bars(299, 900e3, -1), bars(299, 3600e3, -1));
  check('P5 두 추세 아래 + 5분봉 반등 → 숏', m && m.final === 'short', m && m.final);
  check('P6 숏 손절은 위 · 목표는 아래', m && m.plan && m.plan.sl > m.plan.entry && m.plan.tp < m.plan.entry, JSON.stringify(m && m.plan));
}
// P7 오름 추세인데 눌림 없음 → 관망
{
  const m = run(bars(300, 300e3, 1, 0), bars(299, 900e3, 1), bars(299, 3600e3, 1));
  check('P7 추세만 있고 눌림 없음 → 관망', m && m.final === 'flat', m && m.final);
}
// P8 1시간 오름 · 15분 내림(엇갈림) + 5분 과매도 → 관망(예전 회의는 과매도면 롱 쪽으로 기울었음)
{
  const m = run(bars(300, 300e3, -1, 0), bars(299, 900e3, -1), bars(299, 3600e3, 1));
  check('P8 추세 엇갈림 → 관망', m && m.final === 'flat', m && m.final);
}
// P9 내림 추세에서 5분봉 과매도(바닥 잡기) → 롱 안 함
{
  const m = run(bars(300, 300e3, -1, 0), bars(299, 900e3, -1), bars(299, 3600e3, -1));
  check('P9 내림 추세 과매도에서 롱 안 함', m && m.final !== 'long', m && m.final);
}
// P10 trendOf: 옆걸음은 애매(null)일 수 있고 오름/내림은 확실히
check('P10 trendOf 오름/내림', trendOf(bars(299, 900e3, 1)) === 'up' && trendOf(bars(299, 900e3, -1)) === 'down');
check('P11 옆걸음에서 판정 관망', (() => { const m = run(flat(300, 300e3), flat(299, 900e3), flat(299, 3600e3)); return m && m.final === 'flat'; })());
// P12 회의 화면 단계(13명) 그대로
{
  const m = run(bars(300, 300e3, 1, 12), bars(299, 900e3, 1), bars(299, 3600e3, 1));
  const ids = m.steps.map((s) => s.id).join(',');
  check('P12 회의 단계 순서 유지', ids === 'tech,fund,issue,mood,bull,bear,bull,bear,scalp,guard,chief,aggr,safe,neutral,pm', ids);
}
console.log(`총 ${total}개 중 통과 ${pass}개`);
process.exit(pass === total ? 0 : 1);
