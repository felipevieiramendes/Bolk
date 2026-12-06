/* Testes simples das funções de cálculo. Abra tests/index.html no navegador. */
(function () {
  'use strict';
  const C = Bolk.core, S = Bolk.store;
  const results = [];
  function test(name, fn) {
    try { fn(); results.push({ name, ok: true }); }
    catch (e) { results.push({ name, ok: false, msg: e.message }); }
  }
  function eq(a, b, label) {
    const sa = JSON.stringify(a), sb = JSON.stringify(b);
    if (sa !== sb) throw new Error((label ? label + ': ' : '') + 'esperado ' + sb + ', veio ' + sa);
  }
  let seq = 0;
  function W(date, categoryId, durationMin) {
    seq++;
    return { id: 'w' + seq, date, categoryId: categoryId || 'musculacao', durationMin: durationMin || 60, createdAt: '2026-01-01T00:00:' + String(seq).padStart(2, '0') + '.000Z' };
  }
  const DEZ = { id: '2026-12', label: 'Dezembro 2026', start: '2026-12-01', end: '2026-12-31', target: 9 };
  const ANO27 = { id: '2027', label: '2027', start: '2027-01-01', end: '2027-12-31', target: 144 };

  // ----- Datas -----
  test('datas: dias da semana corretos (5/12/2026 é sábado)', () => {
    eq(C.weekday('2026-12-05'), 6);
    eq(C.fmtLong('2026-12-05'), 'sábado, 5 de dezembro');
    eq(C.fmtShort('2026-12-03'), 'Qui, 3 dez');
    eq(C.monthLabel(2026, 12), 'Dezembro 2026');
  });
  test('datas: toISO usa o fuso local (23h não vira o dia seguinte)', () => {
    eq(C.toISO(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
    eq(C.toISO(new Date(2027, 0, 1, 0, 1)), '2027-01-01');
  });
  test('datas: soma de dias atravessa mês, ano e bissexto', () => {
    eq(C.addDays('2026-12-31', 1), '2027-01-01');
    eq(C.addDays('2028-02-28', 1), '2028-02-29');
    eq(C.diffDays('2026-12-01', '2026-12-31'), 30);
    eq(C.isISO('2027-02-30'), false);
  });
  test('duração formatada', () => {
    eq(C.fmtDuration(580), '9h40'); eq(C.fmtDuration(60), '1h'); eq(C.fmtDuration(45), '45 min'); eq(C.fmtDuration(605), '10h05');
  });

  // ----- Regra 1 -----
  test('regra 1: 2 treinos no mesmo dia contam 1 dia para a meta', () => {
    const ws = [W('2026-12-05', 'musculacao'), W('2026-12-05', 'cardio'), W('2026-12-06')];
    const pr = C.periodProgress(DEZ, C.trainedDays(ws), '2026-12-06');
    eq(pr.done, 2);
    eq(C.byDate(ws).get('2026-12-05').map(w => w.categoryId), ['musculacao', 'cardio'], 'o dia mostra as duas atividades');
    eq(C.minutesIn(ws, DEZ.start, DEZ.end), 180, 'mas as horas somam todas as sessões');
  });

  // ----- Regra 3 -----
  test('regra 3: porcentagem acima de 100% (150 de 144 = 104%)', () => {
    const days = new Set();
    for (let i = 0; i < 150; i++) days.add(C.addDays('2027-01-01', i));
    const pr = C.periodProgress(ANO27, days, '2027-12-31');
    eq(pr.done, 150); eq(pr.pct, 104); eq(pr.barPct, 100); eq(pr.reached, true);
  });

  // ----- Regra 4 -----
  test('regra 4: ritmo esperado = meta × dias decorridos ÷ total, arredondado', () => {
    // 2027-03-12 é o dia 71 de 365 → 144 × 71/365 = 28,01 → 28
    const days = new Set(); for (let i = 0; i < 30; i++) days.add(C.addDays('2027-01-01', i * 2));
    const pr = C.periodProgress(ANO27, days, '2027-03-12');
    eq(pr.elapsed, 71); eq(pr.expected, 28); eq(pr.done, 30); eq(pr.diff, 2); eq(pr.pct, 21);
  });
  test('regra 4: atrasado mostra diferença negativa', () => {
    const pr = C.periodProgress(ANO27, new Set(['2027-01-02']), '2027-01-31'); // 144×31/365 = 12,2 → 12
    eq(pr.expected, 12); eq(pr.diff, -11);
  });

  // ----- Regra 2 / dezembro -----
  test('dezembro 2026 tem meta 9 e é o período ativo em dezembro', () => {
    const d = S.defaults();
    const p = C.activePeriod(d.goals.periods, '2026-12-06');
    eq(p.id, '2026-12'); eq(p.target, 9);
    eq(C.activePeriod(d.goals.periods, '2027-01-01').id, '2027');
    // ritmo de dezembro: dia 6 de 31 → 9×6/31 = 1,74 → 2
    eq(C.periodProgress(p, new Set(['2026-12-01', '2026-12-03', '2026-12-05']), '2026-12-06').expected, 2);
  });
  test('regra 2: pede meta quando nenhum período cobre hoje e sugere a do ano anterior', () => {
    const d = S.defaults();
    eq(C.needsGoalFor(d.goals.periods, '2027-06-01'), false);
    eq(C.needsGoalFor(d.goals.periods, '2028-01-01'), true);
    eq(C.suggestYearTarget(d.goals.periods, 2028), 144);
    eq(C.makeYearPeriod(2028, 150), { id: '2028', label: '2028', start: '2028-01-01', end: '2028-12-31', target: 150 });
  });

  // ----- Regra 5 -----
  test('regra 5: semana vai de domingo a sábado', () => {
    eq(C.weekStart('2026-12-05'), '2026-11-29'); // sábado → domingo anterior
    eq(C.weekStart('2026-12-06'), '2026-12-06'); // domingo → ele mesmo
    eq(C.weekStart('2027-01-01'), '2026-12-27'); // semana cruza o ano
    const days = new Set(['2026-11-29', '2026-12-05', '2026-12-06']);
    eq(C.weekCount(days, '2026-11-29'), 2);
    eq(C.weekCount(days, '2026-12-06'), 1);
  });

  // ----- Regras 6 e 7 -----
  test('regra 7: sequência atravessa a virada dez/2026 → jan/2027', () => {
    const d = [];
    // semanas: 06/12, 13/12, 20/12, 27/12 (cruza o ano), 03/01 — todas com 3 dias
    ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27', '2027-01-03'].forEach(w => {
      d.push(C.addDays(w, 1), C.addDays(w, 3), C.addDays(w, 5));
    });
    const s = C.streaks(new Set(d), 3, '2027-01-10'); // semana atual (10/01) sem treinos ainda
    eq(s.current, 5); eq(s.record, 5);
  });
  test('regra 7: semana atual em andamento não quebra; bate a meta → entra na conta', () => {
    const d = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-14', '2026-12-15', '2026-12-16'];
    eq(C.streaks(new Set(d.concat(['2026-12-20'])), 3, '2026-12-22').current, 2, 'em andamento (1/3)');
    eq(C.streaks(new Set(d.concat(['2026-12-20', '2026-12-21', '2026-12-22'])), 3, '2026-12-22').current, 3, 'bateu 3/3');
  });
  test('regra 7: semana encerrada sem bater a meta zera a sequência, recorde fica', () => {
    const d = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-14', '2026-12-15', '2026-12-16',
      '2026-12-21', // semana 20/12 só 1 dia
      '2026-12-28', '2026-12-29', '2026-12-30'];
    const s = C.streaks(new Set(d), 3, '2027-01-04');
    eq(s.current, 1); eq(s.record, 2);
  });
  test('sequência vazia', () => { eq(C.streaks(new Set(), 3, '2026-12-06'), { current: 0, record: 0, currentWeekHit: false }); });

  // ----- Regra 9 -----
  test('regra 9: aviso de backup', () => {
    const d = S.defaults();
    const now = Date.parse('2026-12-06T12:00:00Z');
    eq(C.backupDue(d, now), false, 'sem treinos, sem aviso');
    d.workouts.push(W('2026-12-05'));
    eq(C.backupDue(d, now), true, 'nunca fez backup');
    d.settings.lastBackupAt = '2026-11-20T12:00:00Z'; eq(C.backupDue(d, now), false, '16 dias');
    d.settings.lastBackupAt = '2026-11-01T12:00:00Z'; eq(C.backupDue(d, now), true, '35 dias');
  });

  // ----- Backup -----
  test('backup: exportar e importar restaura tudo igual', () => {
    const d = S.defaults();
    d.workouts.push(W('2026-12-01', 'cardio', 45), W('2026-12-05', 'pilates', 50));
    d.categories.push({ id: 'c-1', name: 'Corrida', color: 'terracota', archived: false });
    d.goals.weeklyTarget = 4;
    d.settings.lastBackupAt = '2026-12-06T10:00:00.000Z';
    d.workouts.forEach(w => { w.updatedAt = w.createdAt; });
    const r = S.validateBackup(JSON.parse(S.serialize(d)));
    eq(r.ok, true);
    eq(r.data, d);
    eq(r.summary, { count: 2, from: '2026-12-01', to: '2026-12-05' });
  });
  test('backup: rejeita arquivos inválidos', () => {
    eq(S.validateBackup({ foo: 1 }).ok, false);
    eq(S.validateBackup([]).ok, false);
    eq(S.validateBackup({ version: 1, workouts: [{ date: '2026-13-01', categoryId: 'x', durationMin: 10 }], categories: [], goals: { periods: [] } }).ok, false);
  });

  // ----- Cores -----
  test('contraste AA (4,5:1) dos textos principais e das cores de categoria', () => {
    const pairs = [['#473439', '#F5EFDA'], ['#75625B', '#F5EFDA'], ['#75625B', '#EFE7CA'], ['#EFE7CA', '#2E2226'], ['#A8988F', '#2E2226'],
      ['#5B2018', '#F5EFDA'], ['#DB7A6C', '#2E2226'], ['#F5EFDA', '#5B2018'], ['#140C0D', '#C9594A'], ['#473439', '#DFD5B3']];
    for (const [a, b] of pairs) if (C.contrast(a, b) < 4.5) throw new Error(a + ' sobre ' + b + ' = ' + C.contrast(a, b).toFixed(2));
    for (const [k, v] of Object.entries(C.PALETTE)) for (const bg of [v.light, v.dark]) {
      const c = C.contrast(C.inkFor(bg), bg);
      if (c < 4.5) throw new Error(k + ' ' + bg + ' = ' + c.toFixed(2));
    }
  });

  // ----- Saída -----
  const out = document.getElementById('out');
  const fails = results.filter(r => !r.ok).length;
  results.forEach(r => {
    const li = document.createElement('li');
    li.className = r.ok ? 'ok' : 'fail';
    li.textContent = (r.ok ? '✓ ' : '✗ ') + r.name + (r.msg ? ' — ' + r.msg : '');
    out.appendChild(li);
  });
  const sum = document.getElementById('summary');
  sum.textContent = fails ? fails + ' de ' + results.length + ' testes falharam' : 'Todos os ' + results.length + ' testes passaram';
  sum.className = fails ? 'fail' : 'ok';
  window.__bolkTests = { total: results.length, fails, results };
})();
