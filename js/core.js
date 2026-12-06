/*
 * Bolk · core.js
 * Funções puras: datas (sempre "YYYY-MM-DD" locais), formatação em pt-BR,
 * paleta de cores e regras de negócio (metas, ritmo, semanas, sequência).
 * Não mexe em DOM nem em armazenamento — por isso é fácil de testar.
 */
(function (global) {
  'use strict';

  // ---------- Datas ----------
  // Trabalhamos com strings "YYYY-MM-DD" no fuso do aparelho. Para contas,
  // convertemos para um "número do dia" usando Date.UTC, que não sofre com
  // horário de verão nem com o fuso — assim evitamos os bugs clássicos de UTC.

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const DIAS_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const DIAS_LETRA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const DAY_MS = 86400000;

  function pad(n) { return String(n).padStart(2, '0'); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /** Date (local) -> "YYYY-MM-DD" */
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayISO() { return toISO(new Date()); }
  function parts(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return { y, m, d };
  }
  function dayNum(iso) {
    const p = parts(iso);
    return Math.round(Date.UTC(p.y, p.m - 1, p.d) / DAY_MS);
  }
  function fromDayNum(n) {
    const d = new Date(n * DAY_MS);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /** Data válida no formato YYYY-MM-DD (rejeita 2027-02-30 etc.) */
  function isISO(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromDayNum(dayNum(s)) === s;
  }
  function addDays(iso, n) { return fromDayNum(dayNum(iso) + n); }
  /** Quantos dias de a até b (b − a). */
  function diffDays(a, b) { return dayNum(b) - dayNum(a); }
  /** 0 = domingo … 6 = sábado */
  function weekday(iso) { return new Date(dayNum(iso) * DAY_MS).getUTCDay(); }
  /** Domingo da semana que contém a data (semana = domingo a sábado). */
  function weekStart(iso) { return addDays(iso, -weekday(iso)); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function monthStart(y, m) { return y + '-' + pad(m) + '-01'; }
  function monthEnd(y, m) { return y + '-' + pad(m) + '-' + pad(daysInMonth(y, m)); }
  /** Soma n meses a (ano, mês 1-12). */
  function addMonths(y, m, n) {
    const t = y * 12 + (m - 1) + n;
    return { y: Math.floor(t / 12), m: (t % 12 + 12) % 12 + 1 };
  }
  function minISO(a, b) { return a < b ? a : b; }
  function maxISO(a, b) { return a > b ? a : b; }

  // ---------- Formatação ----------
  /** "sábado, 5 de dezembro" */
  function fmtLong(iso) {
    const p = parts(iso);
    return DIAS[weekday(iso)] + ', ' + p.d + ' de ' + MESES[p.m - 1];
  }
  /** "Qui, 3 dez" */
  function fmtShort(iso) {
    const p = parts(iso);
    return DIAS_CURTO[weekday(iso)] + ', ' + p.d + ' ' + MESES_CURTO[p.m - 1];
  }
  /** "5 de dezembro de 2026" */
  function fmtFull(iso) {
    const p = parts(iso);
    return p.d + ' de ' + MESES[p.m - 1] + ' de ' + p.y;
  }
  /** "5 dez 2026" */
  function fmtCompact(iso) {
    const p = parts(iso);
    return p.d + ' ' + MESES_CURTO[p.m - 1] + ' ' + p.y;
  }
  /** "Dezembro 2026" */
  function monthLabel(y, m) { return cap(MESES[m - 1]) + ' ' + y; }
  /** 580 -> "9h40", 60 -> "1h", 45 -> "45 min" */
  function fmtDuration(min) {
    min = Math.max(0, Math.round(min || 0));
    const h = Math.floor(min / 60), mm = min % 60;
    if (h === 0) return mm + ' min';
    return h + 'h' + (mm ? pad(mm) : '');
  }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  /** 2.75 -> "2,8" */
  function fmtDecimal(n, casas) {
    return n.toFixed(casas === undefined ? 1 : casas).replace('.', ',');
  }

  // ---------- Cores ----------
  const PALETTE = {
    figo:      { name: 'Figo',        light: '#6E4A55', dark: '#B38D98' },
    verde:     { name: 'Verde folha', light: '#6E8B4E', dark: '#8FAE6E' },
    caramelo:  { name: 'Caramelo',    light: '#A8774A', dark: '#C49468' },
    oliva:     { name: 'Oliva',       light: '#6B6B2E', dark: '#B0B06A' },
    terracota: { name: 'Terracota',   light: '#B5573B', dark: '#D98066' },
    ameixa:    { name: 'Ameixa',      light: '#6B3E6B', dark: '#B18AB1' },
    areia:     { name: 'Areia',       light: '#9A8150', dark: '#CDB78A' },
    chocolate: { name: 'Chocolate',   light: '#5A3A2A', dark: '#A57B62' }
  };
  const INK_LIGHT = '#FFFBF0';
  const INK_DARK = '#140C0D';

  function luminance(hex) {
    const n = hex.replace('#', '');
    const c = [0, 2, 4].map(i => parseInt(n.substr(i, 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  /** Cor de texto (clara ou escura) com melhor contraste sobre o fundo. */
  function inkFor(bg) {
    return contrast(bg, INK_LIGHT) >= contrast(bg, INK_DARK) ? INK_LIGHT : INK_DARK;
  }

  // ---------- Regras ----------

  /** Conjunto de dias (YYYY-MM-DD) com pelo menos um treino. */
  function trainedDays(workouts) {
    const s = new Set();
    for (const w of workouts) s.add(w.date);
    return s;
  }
  /** Mapa data -> treinos daquele dia, na ordem em que foram registrados. */
  function byDate(workouts) {
    const map = new Map();
    for (const w of workouts) {
      if (!map.has(w.date)) map.set(w.date, []);
      map.get(w.date).push(w);
    }
    for (const list of map.values()) list.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return map;
  }
  /** Dias treinados entre start e end (inclusive). Regra 1: conta dias, não sessões. */
  function countDays(daySet, start, end) {
    let c = 0;
    for (const d of daySet) if (d >= start && d <= end) c++;
    return c;
  }
  function minutesIn(workouts, start, end) {
    let t = 0;
    for (const w of workouts) if (w.date >= start && w.date <= end) t += Number(w.durationMin) || 0;
    return t;
  }
  function periodContains(p, iso) { return iso >= p.start && iso <= p.end; }
  function periodLength(p) { return diffDays(p.start, p.end) + 1; }

  /** Período ativo = o que contém a data. Se houver mais de um, o mais curto (mais específico). */
  function activePeriod(periods, today) {
    const list = periods.filter(p => periodContains(p, today));
    list.sort((a, b) => periodLength(a) - periodLength(b));
    return list[0] || null;
  }

  /**
   * Progresso de um período até "today".
   * Regras 3 e 4: meta é mínima (pode passar de 100%) e ritmo esperado é
   * meta × (dias decorridos ÷ total de dias), arredondado. O dia de hoje conta como decorrido.
   */
  function periodProgress(period, daySet, today) {
    const done = countDays(daySet, period.start, period.end);
    const target = Math.max(0, Number(period.target) || 0);
    const total = periodLength(period);
    const elapsed = Math.min(total, Math.max(0, diffDays(period.start, today) + 1));
    const expected = Math.round(target * elapsed / total);
    const pct = target > 0 ? Math.round(done / target * 100) : 0;
    return {
      done, target, pct,
      barPct: Math.min(100, pct),
      reached: target > 0 && done >= target,
      total, elapsed, expected,
      diff: done - expected,
      remaining: Math.max(0, target - done)
    };
  }

  /** Dias treinados na semana que começa no domingo wkStart. */
  function weekCount(daySet, wkStart) {
    return countDays(daySet, wkStart, addDays(wkStart, 6));
  }

  /**
   * Regra 7: sequência = semanas seguidas batendo a meta semanal.
   * A semana atual só entra se já bateu a meta; se ainda não bateu, ela não quebra nada.
   * Atravessa a virada do ano naturalmente (as semanas são contínuas).
   */
  function streaks(daySet, weeklyTarget, today) {
    const target = Math.max(1, Number(weeklyTarget) || 1);
    let first = null;
    for (const d of daySet) if (d <= today && (first === null || d < first)) first = d;
    if (first === null) return { current: 0, record: 0, currentWeekHit: false };
    const thisWeek = weekStart(today);
    let run = 0, record = 0;
    for (let w = weekStart(first); w < thisWeek; w = addDays(w, 7)) {
      if (weekCount(daySet, w) >= target) { run++; if (run > record) record = run; }
      else run = 0;
    }
    const currentWeekHit = weekCount(daySet, thisWeek) >= target;
    const current = run + (currentWeekHit ? 1 : 0);
    return { current, record: Math.max(record, current), currentWeekHit };
  }

  /** Sugestão de meta para um ano novo: a do ano anterior, ou a do ano mais recente, ou 144. */
  function suggestYearTarget(periods, year) {
    const prev = periods.find(p => p.id === String(year - 1));
    if (prev) return prev.target;
    const years = periods.filter(p => /^\d{4}$/.test(p.id)).sort((a, b) => b.id.localeCompare(a.id));
    return years.length ? years[0].target : 144;
  }
  function makeYearPeriod(year, target) {
    return { id: String(year), label: String(year), start: year + '-01-01', end: year + '-12-31', target: Number(target) };
  }
  /** Regra 2: precisa pedir a meta quando nenhum período cobre a data de hoje. */
  function needsGoalFor(periods, today) {
    return !periods.some(p => periodContains(p, today));
  }

  /** Regra 9: aviso de backup. */
  function backupDue(data, nowMs) {
    if (!data.workouts.length) return false;
    const last = data.settings && data.settings.lastBackupAt;
    if (!last) return true;
    const t = Date.parse(last);
    if (isNaN(t)) return true;
    return (nowMs - t) > 30 * DAY_MS;
  }

  /** Último treino registrado (pelo momento em que foi criado). */
  function lastCreated(workouts) {
    let best = null;
    for (const w of workouts) if (!best || String(w.createdAt) > String(best.createdAt)) best = w;
    return best;
  }

  /** Treinos mais recentes por data (e, no mesmo dia, pelo registro). */
  function recentWorkouts(workouts, n) {
    return workouts.slice().sort((a, b) =>
      b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt))
    ).slice(0, n);
  }

  /** Estatísticas por categoria num intervalo: dias distintos e minutos. */
  function categoryStats(workouts, start, end) {
    const out = new Map();
    for (const w of workouts) {
      if (w.date < start || w.date > end) continue;
      if (!out.has(w.categoryId)) out.set(w.categoryId, { days: new Set(), minutes: 0 });
      const s = out.get(w.categoryId);
      s.days.add(w.date);
      s.minutes += Number(w.durationMin) || 0;
    }
    return out;
  }

  /** Média de dias treinados por semana no trecho já decorrido do período. */
  function weeklyAverage(daySet, period, today) {
    const end = minISO(period.end, today);
    if (end < period.start) return 0;
    const days = diffDays(period.start, end) + 1;
    return countDays(daySet, period.start, end) / Math.max(1, days / 7);
  }

  global.Bolk = global.Bolk || {};
  global.Bolk.core = {
    MESES, MESES_CURTO, DIAS, DIAS_CURTO, DIAS_LETRA, PALETTE, INK_LIGHT, INK_DARK,
    pad, cap, toISO, todayISO, parts, isISO, dayNum, addDays, diffDays, weekday, weekStart,
    daysInMonth, monthStart, monthEnd, addMonths, minISO, maxISO,
    fmtLong, fmtShort, fmtFull, fmtCompact, monthLabel, fmtDuration, plural, fmtDecimal,
    luminance, contrast, inkFor,
    trainedDays, byDate, countDays, minutesIn, periodContains, periodLength, activePeriod,
    periodProgress, weekCount, streaks, suggestYearTarget, makeYearPeriod, needsGoalFor,
    backupDue, lastCreated, recentWorkouts, categoryStats, weeklyAverage
  };
})(typeof window !== 'undefined' ? window : globalThis);
