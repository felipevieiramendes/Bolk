/*
 * Bolk · app.js
 * Interface: abas, telas, bottom sheets, backup e service worker.
 * Regras e contas ficam em core.js; armazenamento em store.js.
 */
(function () {
  'use strict';
  const C = Bolk.core;
  const S = Bolk.store;

  let data = S.load();
  const ui = {
    tab: 'inicio',
    calMode: 'mes',
    calY: null, calM: null, calYear: null,
    statsPeriodId: null,
    lastBar: 0,
    renderedDay: C.todayISO()
  };
  const DURATIONS = [30, 45, 60, 90];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Utilidades ----------
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const today = () => C.todayISO();
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function catById(id) { return data.categories.find(c => c.id === id) || { id, name: 'Sem categoria', color: 'areia', archived: true }; }
  function catVar(c) { return 'var(--cat-' + c.color + ')'; }
  function activeCategories() { return data.categories.filter(c => !c.archived); }
  function sortedPeriods() { return data.goals.periods.slice().sort((a, b) => a.start.localeCompare(b.start)); }
  function weeklyTarget() { return data.goals.weeklyTarget; }

  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  /** Estilo de preenchimento de um quadradinho conforme as categorias do dia. */
  function dayFill(list) {
    if (!list || !list.length) return '';
    const cats = [];
    for (const w of list) {
      const c = catById(w.categoryId);
      if (!cats.some(x => x.id === c.id)) cats.push(c);
    }
    const ink = 'color:var(--cat-' + cats[0].color + '-ink);';
    if (cats.length === 1) return 'background:' + catVar(cats[0]) + ';' + ink;
    // Mais de uma categoria: divide o quadradinho em faixas diagonais.
    const step = 100 / cats.length;
    const stops = cats.map((c, i) => catVar(c) + ' ' + (i * step).toFixed(2) + '% ' + ((i + 1) * step).toFixed(2) + '%').join(', ');
    return 'background:linear-gradient(135deg, ' + stops + ');' + ink;
  }

  // ---------- Paleta de categorias (CSS gerado a partir de core.PALETTE) ----------
  function injectPaletteCSS() {
    let light = '', dark = '';
    for (const [k, v] of Object.entries(C.PALETTE)) {
      light += '--cat-' + k + ':' + v.light + ';--cat-' + k + '-ink:' + C.inkFor(v.light) + ';';
      dark += '--cat-' + k + ':' + v.dark + ';--cat-' + k + '-ink:' + C.inkFor(v.dark) + ';';
    }
    const style = document.createElement('style');
    style.textContent = ':root{' + light + '}@media (prefers-color-scheme: dark){:root{' + dark + '}}';
    document.head.appendChild(style);
  }

  // ---------- Persistência ----------
  function persist() {
    if (!S.save(data)) toast('Não foi possível salvar neste aparelho');
    renderActive();
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  // ---------- Bottom sheets ----------
  const sheets = [];
  function openSheet(inner, opts) {
    opts = opts || {};
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    if (opts.kind) wrap.dataset.kind = opts.kind;
    wrap.innerHTML =
      '<div class="sheet-backdrop"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true" tabindex="-1" aria-label="' + esc(opts.label || '') + '">' +
      '<div class="sheet-grip" aria-hidden="true"></div>' +
      (opts.dismissible === false ? '' : '<button class="icon-btn sheet-close" data-sa="close" aria-label="Fechar">' + ICON.close + '</button>') +
      inner + '</div>';
    wrap._dismissible = opts.dismissible !== false;
    wrap._onClose = opts.onClose || null;
    $('#sheet-root').appendChild(wrap);
    document.documentElement.classList.add('has-sheet');
    wrap.addEventListener('click', e => {
      if (e.target.classList.contains('sheet-backdrop') && wrap._dismissible) closeSheet(wrap);
      const b = e.target.closest('[data-sa="close"]');
      if (b) closeSheet(wrap);
    });
    // força o layout antes de animar
    void wrap.offsetHeight;
    wrap.classList.add('open');
    setTimeout(() => { const s = $('.sheet', wrap); if (s) s.focus({ preventScroll: true }); }, 30);
    sheets.push(wrap);
    return wrap;
  }
  function closeSheet(wrap) {
    wrap = wrap || sheets[sheets.length - 1];
    if (!wrap || wrap._closed) return;
    wrap._closed = true;
    const i = sheets.indexOf(wrap);
    if (i >= 0) sheets.splice(i, 1);
    if (wrap._onClose) wrap._onClose();
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), reduceMotion.matches ? 0 : 280);
    if (!sheets.length) document.documentElement.classList.remove('has-sheet');
  }
  function confirmSheet(o) {
    return new Promise(resolve => {
      let done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      const w = openSheet(
        '<h2 class="sheet-title">' + esc(o.title) + '</h2>' +
        (o.html ? '<p class="sheet-text">' + o.html + '</p>' : '') +
        '<div class="sheet-actions">' +
        '<button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-sa="ok">' + esc(o.ok || 'Confirmar') + '</button>' +
        '<button class="btn btn-ghost" data-sa="cancel">Cancelar</button></div>',
        { label: o.title, onClose: () => finish(false) }
      );
      $('[data-sa="ok"]', w).addEventListener('click', () => { finish(true); closeSheet(w); });
      $('[data-sa="cancel"]', w).addEventListener('click', () => closeSheet(w));
    });
  }
  function infoSheet(title, html) {
    const w = openSheet('<h2 class="sheet-title">' + esc(title) + '</h2><p class="sheet-text">' + html + '</p>' +
      '<div class="sheet-actions"><button class="btn btn-primary" data-sa="close">Ok</button></div>', { label: title });
    return w;
  }

  // ---------- Registrar / editar treino ----------
  function defaultCategoryId(last) {
    if (last) { const c = catById(last.categoryId); if (!c.archived) return c.id; }
    const a = activeCategories();
    return a.length ? a[0].id : null;
  }

  function openWorkoutSheet(opts) {
    opts = opts || {};
    const t = today();
    const editing = opts.workout || null;
    const last = C.lastCreated(data.workouts);
    const st = editing
      ? { date: editing.date, categoryId: editing.categoryId, durationMin: editing.durationMin }
      : { date: opts.date && opts.date <= t ? opts.date : t, categoryId: defaultCategoryId(last), durationMin: last ? last.durationMin : 60 };
    const cats = data.categories.filter(c => !c.archived || c.id === st.categoryId);
    if (!cats.length) {
      infoSheet('Sem categorias', 'Crie uma categoria em Ajustes para registrar treinos.');
      return;
    }
    const customActive = DURATIONS.indexOf(st.durationMin) < 0;
    const html =
      '<h2 class="sheet-title">' + (editing ? 'Editar treino' : 'Novo treino') + '</h2>' +
      '<div class="field"><span class="field-label">Data</span>' +
      '<div class="date-row">' +
      '<label class="datefield"><span class="datefield-text" data-ref="datetext"></span>' +
      '<input type="date" data-ref="date" max="' + t + '" value="' + st.date + '" aria-label="Data do treino"></label>' +
      '<button type="button" class="chip chip-sm" data-sa="today">Hoje</button>' +
      '<button type="button" class="chip chip-sm" data-sa="yesterday">Ontem</button>' +
      '</div></div>' +
      '<div class="field"><span class="field-label">Categoria</span><div class="chips" role="radiogroup" aria-label="Categoria">' +
      cats.map(c => '<button type="button" class="chip cat-chip" role="radio" data-sa="cat" data-id="' + esc(c.id) + '">' +
        '<span class="dot" style="background:' + catVar(c) + '"></span>' + esc(c.name) + '</button>').join('') +
      '</div></div>' +
      '<div class="field"><span class="field-label">Duração</span><div class="chips" role="radiogroup" aria-label="Duração">' +
      DURATIONS.map(d => '<button type="button" class="chip" role="radio" data-sa="dur" data-min="' + d + '">' + d + ' min</button>').join('') +
      '<label class="chip chip-input" data-ref="customwrap"><input type="number" inputmode="numeric" min="1" max="1440" placeholder="Outro" data-ref="custom" aria-label="Outra duração em minutos"' +
      (customActive ? ' value="' + st.durationMin + '"' : '') + '><span>min</span></label>' +
      '</div></div>' +
      '<p class="form-error" data-ref="error" role="alert"></p>' +
      '<div class="sheet-actions">' +
      '<button type="button" class="btn btn-primary" data-sa="save">Salvar</button>' +
      (editing ? '<button type="button" class="btn btn-danger" data-sa="delete">Apagar treino</button>' : '') +
      '</div>';

    const w = openSheet(html, { label: editing ? 'Editar treino' : 'Novo treino' });
    const ref = n => $('[data-ref="' + n + '"]', w);
    const dateInput = ref('date');
    const custom = ref('custom');

    function paint() {
      const prefix = st.date === t ? 'Hoje · ' : st.date === C.addDays(t, -1) ? 'Ontem · ' : '';
      const p = C.parts(st.date), y = C.parts(t).y;
      ref('datetext').textContent = prefix + C.fmtLong(st.date) + (p.y !== y ? ' de ' + p.y : '');
      $('[data-sa="today"]', w).classList.toggle('on', st.date === t);
      $('[data-sa="yesterday"]', w).classList.toggle('on', st.date === C.addDays(t, -1));
      $$('[data-sa="cat"]', w).forEach(b => {
        const on = b.dataset.id === st.categoryId;
        b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
      });
      const isPreset = DURATIONS.indexOf(st.durationMin) >= 0 && document.activeElement !== custom;
      $$('[data-sa="dur"]', w).forEach(b => {
        const on = isPreset && Number(b.dataset.min) === st.durationMin;
        b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
      });
      ref('customwrap').classList.toggle('on', !isPreset);
    }

    function setDate(v) {
      ref('error').textContent = '';
      if (!C.isISO(v)) { dateInput.value = st.date; return; }
      if (v > t) { toast('Não dá para registrar treinos no futuro'); v = t; }
      st.date = v; dateInput.value = v; paint();
    }
    dateInput.addEventListener('change', () => setDate(dateInput.value));
    dateInput.addEventListener('blur', () => { if (!dateInput.value) dateInput.value = st.date; });
    custom.addEventListener('input', () => {
      const n = Math.round(Number(custom.value));
      if (n > 0) st.durationMin = n;
      paint();
    });
    custom.addEventListener('focus', paint);
    custom.addEventListener('blur', paint);

    w.addEventListener('click', async e => {
      const b = e.target.closest('[data-sa]');
      if (!b) return;
      const a = b.dataset.sa;
      if (a === 'today') setDate(t);
      else if (a === 'yesterday') setDate(C.addDays(t, -1));
      else if (a === 'cat') { st.categoryId = b.dataset.id; paint(); }
      else if (a === 'dur') { st.durationMin = Number(b.dataset.min); custom.value = ''; paint(); }
      else if (a === 'save') save();
      else if (a === 'delete') {
        const ok = await confirmSheet({ title: 'Apagar treino?', html: esc(C.fmtShort(editing.date) + ' · ' + catById(editing.categoryId).name + ' · ' + editing.durationMin + ' min') + '<br>Isso não pode ser desfeito.', ok: 'Apagar', danger: true });
        if (!ok) return;
        data.workouts = data.workouts.filter(x => x.id !== editing.id);
        closeSheet(w); persist(); toast('Treino apagado');
      }
    });

    function save() {
      const err = ref('error');
      const dur = Math.round(Number(st.durationMin));
      if (!C.isISO(st.date) || st.date > today()) { err.textContent = 'Escolha uma data até hoje.'; return; }
      if (!st.categoryId) { err.textContent = 'Escolha uma categoria.'; return; }
      if (!(dur >= 1 && dur <= 1440)) { err.textContent = 'Informe uma duração entre 1 e 1440 minutos.'; return; }
      const now = new Date().toISOString();
      if (editing) {
        const x = data.workouts.find(v => v.id === editing.id);
        if (x) Object.assign(x, { date: st.date, categoryId: st.categoryId, durationMin: dur, updatedAt: now });
      } else {
        data.workouts.push({ id: S.uuid(), date: st.date, categoryId: st.categoryId, durationMin: dur, createdAt: now, updatedAt: now });
      }
      closeSheet(w); persist();
      toast(editing ? 'Treino atualizado' : 'Treino salvo');
    }
    paint();
  }

  // ---------- Treinos de um dia ----------
  function openDaySheet(date) {
    const t = today();
    if (date > t) return;
    const list = (C.byDate(data.workouts).get(date) || []);
    const p = C.parts(date);
    const title = C.cap(C.fmtLong(date)) + (p.y !== C.parts(t).y ? ' de ' + p.y : '');
    const w = openSheet(
      '<h2 class="sheet-title">' + esc(title) + '</h2>' +
      (list.length
        ? '<ul class="list">' + list.map(x => workoutRow(x, false)).join('') + '</ul>'
        : '<p class="sheet-text muted">Nenhum treino neste dia.</p>') +
      '<div class="sheet-actions"><button class="btn btn-primary" data-sa="add">Adicionar treino neste dia</button></div>',
      { label: title }
    );
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-action="edit"], [data-sa="add"]');
      if (!b) return;
      e.stopPropagation();
      closeSheet(w);
      if (b.dataset.sa === 'add') openWorkoutSheet({ date });
      else openWorkoutSheet({ workout: data.workouts.find(x => x.id === b.dataset.id) });
    });
  }

  function workoutRow(x, withDate) {
    const c = catById(x.categoryId);
    return '<li><button class="row" data-action="edit" data-id="' + esc(x.id) + '">' +
      '<span class="dot" style="background:' + catVar(c) + '"></span>' +
      '<span class="row-main">' + (withDate ? esc(C.fmtShort(x.date)) + ' · ' : '') + esc(c.name) + '</span>' +
      '<span class="row-side">' + x.durationMin + ' min</span>' +
      '<span class="row-chev">' + ICON.chevron + '</span></button></li>';
  }

  // ---------- Início ----------
  function renderHome() {
    const t = today();
    const days = C.trainedDays(data.workouts);
    const map = C.byDate(data.workouts);
    const period = C.activePeriod(data.goals.periods, t);
    let h = '<header class="home-head"><div class="logo">bolk</div>' +
      '<p class="today-line">' + esc(C.cap(C.fmtLong(t))) + '</p>' +
      (period ? '<p class="period-line">' + esc(period.label) + '</p>' : '') + '</header>';

    // Card da meta
    let barTo = 0;
    if (period) {
      const pr = C.periodProgress(period, days, t);
      barTo = pr.barPct;
      let pace;
      if (pr.diff > 0) pace = 'No ritmo: esperado até hoje <b>' + pr.expected + '</b> · você está <b class="pos">+' + pr.diff + '</b>';
      else if (pr.diff === 0) pace = 'No ritmo: esperado até hoje <b>' + pr.expected + '</b> · você está em dia';
      else pace = 'Abaixo do ritmo: esperado até hoje <b>' + pr.expected + '</b> · você está <b class="neg">−' + (-pr.diff) + '</b>';
      h += '<section class="card goal-card" aria-label="Meta do período">' +
        '<div class="goal-top"><div class="goal-count"><span class="num-xl">' + pr.done + '</span>' +
        '<span class="goal-of">de ' + C.plural(pr.target, 'treino', 'treinos') + '</span></div>' +
        '<div class="goal-pct">' + pr.pct + '%</div></div>' +
        '<div class="bar" role="progressbar" aria-label="Progresso da meta" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pr.barPct + '">' +
        '<div class="bar-fill" style="width:' + ui.lastBar + '%"></div></div>' +
        '<p class="pace">' + pace + '</p>' +
        (pr.reached ? '<span class="badge">' + ICON.check + 'Meta batida</span>' : '') +
        '</section>';
    } else {
      h += '<section class="card"><p style="margin-bottom:12px">Nenhuma meta para hoje.</p><button class="btn btn-primary" data-action="goto-settings">Definir meta</button></section>';
    }

    // Card da semana
    const ws = C.weekStart(t);
    const wt = weeklyTarget();
    const wc = C.weekCount(days, ws);
    let week = '';
    for (let i = 0; i < 7; i++) {
      const d = C.addDays(ws, i);
      const list = map.get(d);
      const cls = ['sq', 'wk-sq'];
      if (list) cls.push('trained');
      if (d === t) cls.push('today');
      if (d > t) cls.push('future');
      week += '<div class="wk-day"><span class="wk-letter" aria-hidden="true">' + C.DIAS_LETRA[i] + '</span>' +
        '<button class="' + cls.join(' ') + '" data-action="day" data-date="' + d + '"' + (d > t ? ' disabled' : '') +
        ' style="' + dayFill(list) + '" aria-label="' + esc(C.fmtLong(d)) + (list ? ', treinou' : '') + '">' + C.parts(d).d + '</button></div>';
    }
    const weekMsg = wc >= wt
      ? '<span class="hit">' + ICON.check + '</span>' + wc + ' de ' + wt + ' nesta semana · meta batida'
      : wc + ' de ' + wt + ' nesta semana · falta ' + (wt - wc);
    h += '<section class="card"><h2 class="card-title">Esta semana</h2><div class="week-row">' + week + '</div>' +
      '<p class="week-msg">' + weekMsg + '</p></section>';

    // Sequência e mês
    const sk = C.streaks(days, wt, t);
    const p = C.parts(t);
    const ms = C.monthStart(p.y, p.m), me = C.monthEnd(p.y, p.m);
    const monthDays = C.countDays(days, ms, me);
    const monthMin = C.minutesIn(data.workouts, ms, me);
    h += '<div class="grid-2">' +
      '<section class="card stat"><h2 class="card-title">Semanas seguidas</h2><div class="num-lg">' + sk.current + '</div>' +
      '<p class="muted small">Recorde: ' + sk.record + '</p></section>' +
      '<section class="card stat"><h2 class="card-title">Este mês</h2><div class="num-lg">' + monthDays + '</div>' +
      '<p class="muted small">' + (monthDays === 1 ? 'treino' : 'treinos') + ' · ' + C.fmtDuration(monthMin) + '</p></section></div>';

    // Últimos treinos
    const recent = C.recentWorkouts(data.workouts, 4);
    h += '<section class="card"><h2 class="card-title">Últimos treinos</h2>' +
      (recent.length ? '<ul class="list">' + recent.map(x => workoutRow(x, true)).join('') + '</ul>'
        : '<p class="muted empty">Nenhum treino ainda. Toque no <b>+</b> para registrar o primeiro.</p>') +
      '</section>';

    // Aviso de backup
    if (C.backupDue(data, Date.now())) {
      h += '<section class="notice"><p>Faz tempo que você não faz backup.</p>' +
        '<button class="btn btn-small" data-action="goto-backup">Fazer backup</button></section>';
    }

    const el = $('#tab-inicio');
    el.innerHTML = h;
    const fill = $('.bar-fill', el);
    if (fill) requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = barTo + '%'; }));
    ui.lastBar = barTo;
  }

  // ---------- Calendário ----------
  function legendHTML() {
    return '<div class="legend">' + activeCategories().map(c =>
      '<span class="legend-item"><span class="dot" style="background:' + catVar(c) + '"></span>' + esc(c.name) + '</span>').join('') + '</div>';
  }

  function renderCalendar() {
    const t = today();
    const tp = C.parts(t);
    if (ui.calY === null) { ui.calY = tp.y; ui.calM = tp.m; ui.calYear = tp.y; }
    let h = '<header class="screen-head"><h1 class="screen-title">Calendário</h1></header>' +
      '<div class="seg" role="tablist" aria-label="Visualização">' +
      '<button class="seg-btn' + (ui.calMode === 'mes' ? ' on' : '') + '" role="tab" aria-selected="' + (ui.calMode === 'mes') + '" data-action="cal-mode" data-mode="mes">Mês</button>' +
      '<button class="seg-btn' + (ui.calMode === 'ano' ? ' on' : '') + '" role="tab" aria-selected="' + (ui.calMode === 'ano') + '" data-action="cal-mode" data-mode="ano">Ano</button></div>';
    h += ui.calMode === 'mes' ? monthView(t) : yearView(t);
    h += legendHTML();
    $('#tab-calendario').innerHTML = h;
  }

  function monthView(t) {
    const y = ui.calY, m = ui.calM;
    const ms = C.monthStart(y, m), me = C.monthEnd(y, m);
    const days = C.trainedDays(data.workouts);
    const map = C.byDate(data.workouts);
    const wt = weeklyTarget();
    const count = C.countDays(days, ms, me);
    let h = '<section class="card cal-card"><div class="cal-head">' +
      '<button class="icon-btn" data-action="cal-prev" aria-label="Mês anterior">' + ICON.left + '</button>' +
      '<div class="cal-title"><h2>' + C.monthLabel(y, m) + '</h2><p class="muted small">' + C.plural(count, 'treino', 'treinos') + '</p></div>' +
      '<button class="icon-btn" data-action="cal-next" aria-label="Próximo mês">' + ICON.right + '</button></div>';
    h += '<div class="month-grid" role="grid">';
    for (let i = 0; i < 7; i++) h += '<span class="mg-letter" aria-hidden="true">' + C.DIAS_LETRA[i] + '</span>';
    h += '<span class="mg-letter" aria-hidden="true"></span>';
    for (let w = C.weekStart(ms); w <= me; w = C.addDays(w, 7)) {
      for (let i = 0; i < 7; i++) {
        const d = C.addDays(w, i);
        if (d < ms || d > me) { h += '<span class="cell-out"></span>'; continue; }
        const list = map.get(d);
        const cls = ['sq', 'day'];
        if (list) cls.push('trained');
        if (d === t) cls.push('today');
        if (d > t) cls.push('future');
        const label = C.fmtLong(d) + (list ? ', ' + C.plural(list.length, 'treino', 'treinos') : '');
        h += '<button class="' + cls.join(' ') + '" data-action="day" data-date="' + d + '"' + (d > t ? ' disabled' : '') +
          ' style="' + dayFill(list) + '" aria-label="' + esc(label) + '">' + C.parts(d).d + '</button>';
      }
      if (w > t) h += '<span class="wk-st"></span>';
      else {
        const c = C.weekCount(days, w);
        h += c >= wt
          ? '<span class="wk-st hit" aria-label="Semana com meta batida">' + ICON.check + '</span>'
          : '<span class="wk-st" aria-label="' + c + ' de ' + wt + ' na semana">' + c + '/' + wt + '</span>';
      }
    }
    h += '</div></section>';
    return h;
  }

  function periodForYear(Y) {
    const ps = data.goals.periods;
    return ps.find(p => p.id === String(Y)) ||
      ps.find(p => p.start <= Y + '-12-31' && p.end >= Y + '-01-01') || null;
  }

  function yearView(t) {
    const Y = ui.calYear;
    const days = C.trainedDays(data.workouts);
    const map = C.byDate(data.workouts);
    const period = periodForYear(Y);
    let h = '<section class="card cal-card"><div class="cal-head">' +
      '<button class="icon-btn" data-action="year-prev" aria-label="Ano anterior">' + ICON.left + '</button>' +
      '<div class="cal-title"><h2>' + Y + '</h2>';
    if (period) {
      const pr = C.periodProgress(period, days, t);
      h += '<p class="muted small">' + (period.id !== String(Y) ? esc(period.label) + ': ' : '') +
        '<b class="strong">' + pr.done + '</b> de ' + pr.target + ' · <b class="accent">' + pr.pct + '%</b></p>';
    } else {
      h += '<p class="muted small">' + C.plural(C.countDays(days, Y + '-01-01', Y + '-12-31'), 'treino', 'treinos') + ' · sem meta</p>';
    }
    h += '</div><button class="icon-btn" data-action="year-next" aria-label="Próximo ano">' + ICON.right + '</button></div>';
    h += '<div class="year-grid">';
    for (let m = 1; m <= 12; m++) {
      const ms = C.monthStart(Y, m), me = C.monthEnd(Y, m);
      const cnt = C.countDays(days, ms, me);
      let cells = '';
      for (let i = 0; i < C.weekday(ms); i++) cells += '<span></span>';
      for (let d = ms; d <= me; d = C.addDays(d, 1)) {
        const list = map.get(d);
        cells += '<span class="msq' + (list ? ' trained' : '') + (d > t ? ' future' : '') + (d === t ? ' today' : '') + '" style="' + dayFill(list) + '"></span>';
      }
      h += '<button class="mini" data-action="open-month" data-y="' + Y + '" data-m="' + m + '" aria-label="' + C.monthLabel(Y, m) + ', ' + C.plural(cnt, 'treino', 'treinos') + '">' +
        '<span class="mini-head"><span class="mini-name">' + C.cap(C.MESES_CURTO[m - 1]) + '</span><span class="mini-count">' + (cnt || '') + '</span></span>' +
        '<span class="mini-grid">' + cells + '</span></button>';
    }
    h += '</div></section>';
    return h;
  }

  // ---------- Estatísticas ----------
  function renderStats() {
    const t = today();
    const periods = sortedPeriods();
    const el = $('#tab-estatisticas');
    if (!periods.length) { el.innerHTML = '<header class="screen-head"><h1 class="screen-title">Estatísticas</h1></header><p class="muted">Defina uma meta em Ajustes.</p>'; return; }
    if (!periods.some(p => p.id === ui.statsPeriodId)) {
      const a = C.activePeriod(periods, t);
      ui.statsPeriodId = (a || periods.filter(p => p.start <= t).pop() || periods[0]).id;
    }
    const p = periods.find(x => x.id === ui.statsPeriodId);
    const days = C.trainedDays(data.workouts);
    const pr = C.periodProgress(p, days, t);
    const sk = C.streaks(days, weeklyTarget(), t);
    const ref = C.periodContains(p, t) ? t : (t > p.end ? p.end : p.start);
    const rp = C.parts(ref);
    const ms = C.monthStart(rp.y, rp.m), me = C.monthEnd(rp.y, rp.m);
    const mDays = C.countDays(days, ms, me), mMin = C.minutesIn(data.workouts, ms, me);
    const ys = rp.y + '-01-01', ye = rp.y + '-12-31';
    const yDays = C.countDays(days, ys, ye), yMin = C.minutesIn(data.workouts, ys, ye);
    const avg = C.weeklyAverage(days, p, t);

    let h = '<header class="screen-head"><h1 class="screen-title">Estatísticas</h1></header>' +
      '<div class="chips chips-scroll" role="tablist" aria-label="Período">' +
      periods.map(x => '<button class="chip' + (x.id === p.id ? ' on' : '') + '" role="tab" aria-selected="' + (x.id === p.id) + '" data-action="stats-period" data-id="' + esc(x.id) + '">' + esc(x.label) + '</button>').join('') +
      '</div>';

    h += '<section class="card"><h2 class="card-title">Meta · ' + esc(p.label) + '</h2>' +
      '<div class="goal-top"><div class="goal-count"><span class="num-lg">' + pr.done + '</span><span class="goal-of">de ' + C.plural(pr.target, 'treino', 'treinos') + '</span></div>' +
      '<div class="goal-pct small-pct">' + pr.pct + '%</div></div>' +
      '<div class="bar"><div class="bar-fill" style="width:' + pr.barPct + '%"></div></div>' +
      (pr.reached ? '<span class="badge">' + ICON.check + 'Meta batida</span>' : '') + '</section>';

    h += '<div class="grid-2">' +
      '<section class="card stat"><h2 class="card-title">Sequência</h2><div class="num-lg">' + sk.current + '</div><p class="muted small">' + (sk.current === 1 ? 'semana' : 'semanas') + ' · recorde ' + sk.record + '</p></section>' +
      '<section class="card stat"><h2 class="card-title">Média semanal</h2><div class="num-lg">' + C.fmtDecimal(avg) + '</div><p class="muted small">dias/semana · meta ' + weeklyTarget() + '</p></section>' +
      '<section class="card stat"><h2 class="card-title">' + esc(C.monthLabel(rp.y, rp.m)) + '</h2><div class="num-lg">' + mDays + '</div><p class="muted small">' + (mDays === 1 ? 'treino' : 'treinos') + ' · ' + C.fmtDuration(mMin) + '</p></section>' +
      '<section class="card stat"><h2 class="card-title">Ano ' + rp.y + '</h2><div class="num-lg">' + yDays + '</div><p class="muted small">' + (yDays === 1 ? 'treino' : 'treinos') + ' · ' + C.fmtDuration(yMin) + '</p></section>' +
      '</div>';

    // Por categoria
    const cs = C.categoryStats(data.workouts, p.start, p.end);
    const rows = Array.from(cs.entries()).map(([id, s]) => ({ c: catById(id), days: s.days.size, min: s.minutes }))
      .sort((a, b) => b.days - a.days || b.min - a.min);
    const maxD = Math.max(1, ...rows.map(r => r.days));
    h += '<section class="card"><h2 class="card-title">Por categoria</h2>' +
      (rows.length ? '<ul class="hbars">' + rows.map(r =>
        '<li><div class="hbar-top"><span><span class="dot" style="background:' + catVar(r.c) + '"></span>' + esc(r.c.name) + '</span>' +
        '<span class="muted small">' + C.plural(r.days, 'dia', 'dias') + ' · ' + C.fmtDuration(r.min) + '</span></div>' +
        '<div class="hbar"><div style="width:' + (r.days / maxD * 100).toFixed(1) + '%;background:' + catVar(r.c) + '"></div></div></li>').join('') + '</ul>'
        : '<p class="muted empty">Nenhum treino neste período.</p>') +
      '</section>';

    // Por mês (ou por semana se o período tiver um mês só)
    const sp = C.parts(p.start), ep = C.parts(p.end);
    const buckets = [];
    if (sp.y === ep.y && sp.m === ep.m) {
      for (let w = C.weekStart(p.start); w <= p.end; w = C.addDays(w, 7)) {
        const a = C.maxISO(w, p.start), b = C.minISO(C.addDays(w, 6), p.end);
        buckets.push({ label: C.parts(a).d + '–' + C.parts(b).d, value: C.countDays(days, a, b), future: a > t, current: a <= t && t <= b });
      }
    } else {
      let cur = { y: sp.y, m: sp.m };
      while (cur.y < ep.y || (cur.y === ep.y && cur.m <= ep.m)) {
        const a = C.maxISO(C.monthStart(cur.y, cur.m), p.start), b = C.minISO(C.monthEnd(cur.y, cur.m), p.end);
        buckets.push({ label: C.cap(C.MESES_CURTO[cur.m - 1]), value: C.countDays(days, a, b), future: a > t, current: a <= t && t <= b });
        cur = C.addMonths(cur.y, cur.m, 1);
      }
    }
    const maxV = Math.max(1, ...buckets.map(b => b.value));
    h += '<section class="card"><h2 class="card-title">' + (buckets.length && sp.m === ep.m && sp.y === ep.y ? 'Treinos por semana' : 'Treinos por mês') + '</h2>' +
      '<div class="vbars" style="--n:' + buckets.length + '">' + buckets.map(b =>
        '<div class="vbar' + (b.future ? ' future' : '') + (b.current ? ' current' : '') + '">' +
        '<span class="vbar-val">' + (b.future ? '' : b.value) + '</span>' +
        '<span class="vbar-track"><span class="vbar-fill" style="height:' + (b.value / maxV * 100).toFixed(1) + '%"></span></span>' +
        '<span class="vbar-label">' + b.label + '</span></div>').join('') +
      '</div></section>';

    el.innerHTML = h;
  }

  // ---------- Ajustes ----------
  function renderSettings() {
    const t = today();
    const active = C.activePeriod(data.goals.periods, t);
    const usedCats = new Set(data.workouts.map(w => w.categoryId));
    const last = data.settings.lastBackupAt;
    let h = '<header class="screen-head"><h1 class="screen-title">Ajustes</h1></header>';

    h += '<section class="card"><h2 class="card-title">Metas</h2><div class="set-list">' +
      sortedPeriods().map(p =>
        '<div class="set-row"><div class="set-text"><div class="set-label">' + esc(p.label) + (active && active.id === p.id ? ' <span class="tag">atual</span>' : '') + '</div>' +
        '<div class="muted small">' + C.fmtCompact(p.start) + ' – ' + C.fmtCompact(p.end) + '</div></div>' +
        '<input class="num-input" type="number" inputmode="numeric" min="1" max="3660" value="' + p.target + '" data-period="' + esc(p.id) + '" aria-label="Meta de ' + esc(p.label) + '">' +
        (active && active.id === p.id ? '<span class="icon-spacer"></span>' :
          '<button class="icon-btn" data-action="del-period" data-id="' + esc(p.id) + '" aria-label="Remover meta de ' + esc(p.label) + '">' + ICON.close + '</button>') +
        '</div>').join('') +
      '</div><button class="btn btn-ghost btn-block" data-action="add-year">+ Adicionar meta de um ano</button>' +
      '<div class="set-row set-row-sep"><div class="set-text"><div class="set-label">Meta semanal</div><div class="muted small">Dias treinados por semana (domingo a sábado)</div></div>' +
      '<div class="stepper"><button class="icon-btn" data-action="wk-minus" aria-label="Diminuir meta semanal">−</button>' +
      '<span class="stepper-val">' + weeklyTarget() + '</span>' +
      '<button class="icon-btn" data-action="wk-plus" aria-label="Aumentar meta semanal">+</button></div></div>' +
      '</section>';

    h += '<section class="card"><h2 class="card-title">Categorias</h2><ul class="list">' +
      data.categories.map(c =>
        '<li><button class="row" data-action="edit-cat" data-id="' + esc(c.id) + '">' +
        '<span class="dot" style="background:' + catVar(c) + '"></span>' +
        '<span class="row-main">' + esc(c.name) + (c.archived ? ' <span class="tag">arquivada</span>' : '') + '</span>' +
        '<span class="row-side">' + (usedCats.has(c.id) ? C.plural(data.workouts.filter(w => w.categoryId === c.id).length, 'treino', 'treinos') : '') + '</span>' +
        '<span class="row-chev">' + ICON.chevron + '</span></button></li>').join('') +
      '</ul><button class="btn btn-ghost btn-block" data-action="new-cat">+ Nova categoria</button></section>';

    h += '<section class="card" id="backup"><h2 class="card-title">Backup</h2>' +
      '<p class="small">Seus dados ficam só neste aparelho. Exporte um backup de vez em quando e guarde o arquivo no app Arquivos ou no iCloud.</p>' +
      '<p class="muted small">Último backup: ' + (last ? esc(C.fmtFull(C.toISO(new Date(last)))) : 'nunca') + '</p>' +
      '<div class="btn-stack"><button class="btn btn-primary" data-action="export">Exportar backup</button>' +
      '<button class="btn btn-ghost" data-action="import">Importar backup</button></div>' +
      '<input type="file" id="import-file" accept="application/json,.json" hidden></section>';

    h += '<section class="card"><h2 class="card-title">Sobre</h2>' +
      '<p><span class="logo logo-inline">bolk</span></p>' +
      '<p class="muted small">Versão <span id="app-version">' + esc(appVersion) + '</span> · ' + C.plural(data.workouts.length, 'treino registrado', 'treinos registrados') + '</p>' +
      '<p class="muted small">O tema claro/escuro segue o do iPhone.</p></section>';

    $('#tab-ajustes').innerHTML = h;
  }

  function openAddYearSheet() {
    const t = today();
    const years = data.goals.periods.filter(p => /^\d{4}$/.test(p.id)).map(p => Number(p.id));
    let year = Math.max(C.parts(t).y, ...years) + (years.length ? 1 : 0);
    if (!years.includes(C.parts(t).y) && C.needsGoalFor(data.goals.periods, t)) year = C.parts(t).y;
    const w = openSheet(
      '<h2 class="sheet-title">Meta de um ano</h2>' +
      '<label class="field"><span class="field-label">Ano</span><input class="text-input" type="number" inputmode="numeric" data-ref="year" value="' + year + '" min="2000" max="2100"></label>' +
      '<label class="field"><span class="field-label">Meta (dias treinados)</span><input class="text-input" type="number" inputmode="numeric" data-ref="target" value="' + C.suggestYearTarget(data.goals.periods, year) + '" min="1" max="366"></label>' +
      '<p class="form-error" data-ref="error" role="alert"></p>' +
      '<div class="sheet-actions"><button class="btn btn-primary" data-sa="save">Salvar</button></div>',
      { label: 'Meta de um ano' });
    $('[data-sa="save"]', w).addEventListener('click', () => {
      const y = Math.round(Number($('[data-ref="year"]', w).value));
      const tg = Math.round(Number($('[data-ref="target"]', w).value));
      const err = $('[data-ref="error"]', w);
      if (!(y >= 2000 && y <= 2100)) { err.textContent = 'Informe um ano válido.'; return; }
      if (data.goals.periods.some(p => p.id === String(y))) { err.textContent = 'Já existe uma meta para ' + y + '. Edite-a na lista.'; return; }
      if (!(tg >= 1 && tg <= 366)) { err.textContent = 'Informe uma meta entre 1 e 366.'; return; }
      data.goals.periods.push(C.makeYearPeriod(y, tg));
      data.goals.periods.sort((a, b) => a.start.localeCompare(b.start));
      closeSheet(w); persist(); toast('Meta de ' + y + ' salva');
    });
  }

  function openCategorySheet(cat) {
    const editing = cat || null;
    const st = { name: editing ? editing.name : '', color: editing ? editing.color : firstUnusedColor() };
    const used = editing && data.workouts.some(w => w.categoryId === editing.id);
    const w = openSheet(
      '<h2 class="sheet-title">' + (editing ? 'Editar categoria' : 'Nova categoria') + '</h2>' +
      '<label class="field"><span class="field-label">Nome</span><input class="text-input" type="text" maxlength="30" data-ref="name" value="' + esc(st.name) + '" placeholder="Ex.: Corrida" autocomplete="off"></label>' +
      '<div class="field"><span class="field-label">Cor</span><div class="swatches" role="radiogroup" aria-label="Cor">' +
      Object.entries(C.PALETTE).map(([k, v]) =>
        '<button type="button" class="swatch" role="radio" data-sa="color" data-color="' + k + '" style="background:var(--cat-' + k + ')" aria-label="' + v.name + '"></button>').join('') +
      '</div></div>' +
      '<p class="form-error" data-ref="error" role="alert"></p>' +
      '<div class="sheet-actions"><button class="btn btn-primary" data-sa="save">Salvar</button>' +
      (editing ? (used
        ? '<button class="btn btn-ghost" data-sa="archive">' + (editing.archived ? 'Reativar categoria' : 'Arquivar categoria') + '</button>'
        : '<button class="btn btn-danger" data-sa="delete">Apagar categoria</button>') : '') +
      '</div>' +
      (editing && used && !editing.archived ? '<p class="muted small center">Categorias com treinos são arquivadas (não apagadas) para não perder o histórico.</p>' : ''),
      { label: editing ? 'Editar categoria' : 'Nova categoria' });
    const paint = () => $$('[data-sa="color"]', w).forEach(b => {
      const on = b.dataset.color === st.color;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
    });
    paint();
    w.addEventListener('click', async e => {
      const b = e.target.closest('[data-sa]');
      if (!b) return;
      const err = $('[data-ref="error"]', w);
      if (b.dataset.sa === 'color') { st.color = b.dataset.color; paint(); }
      else if (b.dataset.sa === 'save') {
        const name = $('[data-ref="name"]', w).value.trim();
        if (!name) { err.textContent = 'Dê um nome à categoria.'; return; }
        if (data.categories.some(c => c.name.toLowerCase() === name.toLowerCase() && (!editing || c.id !== editing.id))) { err.textContent = 'Já existe uma categoria com esse nome.'; return; }
        if (editing) Object.assign(data.categories.find(c => c.id === editing.id), { name, color: st.color });
        else data.categories.push({ id: 'c-' + S.uuid().slice(0, 8), name, color: st.color, archived: false });
        closeSheet(w); persist(); toast('Categoria salva');
      } else if (b.dataset.sa === 'archive') {
        const c = data.categories.find(x => x.id === editing.id);
        if (!c.archived && activeCategories().length <= 1) { err.textContent = 'Mantenha pelo menos uma categoria ativa.'; return; }
        c.archived = !c.archived;
        closeSheet(w); persist(); toast(c.archived ? 'Categoria arquivada' : 'Categoria reativada');
      } else if (b.dataset.sa === 'delete') {
        if (!editing.archived && activeCategories().length <= 1) { err.textContent = 'Mantenha pelo menos uma categoria ativa.'; return; }
        const ok = await confirmSheet({ title: 'Apagar categoria?', html: esc(editing.name) + ' ainda não tem treinos.', ok: 'Apagar', danger: true });
        if (!ok) return;
        data.categories = data.categories.filter(c => c.id !== editing.id);
        closeSheet(w); persist(); toast('Categoria apagada');
      }
    });
  }
  function firstUnusedColor() {
    const used = new Set(data.categories.map(c => c.color));
    return Object.keys(C.PALETTE).find(k => !used.has(k)) || 'oliva';
  }

  // ---------- Meta de ano novo (regra 2) ----------
  function checkYearGoal() {
    const t = today();
    if (!C.needsGoalFor(data.goals.periods, t)) return;
    if ($('.sheet-wrap[data-kind="yeargoal"]')) return;
    const y = C.parts(t).y;
    const sug = C.suggestYearTarget(data.goals.periods, y);
    const prev = data.goals.periods.find(p => p.id === String(y - 1));
    const w = openSheet(
      '<div class="newyear"><div class="logo">bolk</div>' +
      '<h2 class="sheet-title">Meta de ' + y + '</h2>' +
      '<p class="sheet-text">Quantos dias você quer treinar em ' + y + '?' + (prev ? ' Em ' + (y - 1) + ' a meta foi ' + prev.target + '.' : '') + '</p>' +
      '<input class="text-input big-input" type="number" inputmode="numeric" min="1" max="366" value="' + sug + '" data-ref="target" aria-label="Meta do ano">' +
      '<p class="form-error" data-ref="error" role="alert"></p>' +
      '<div class="sheet-actions"><button class="btn btn-primary" data-sa="save">Começar ' + y + '</button></div></div>',
      { dismissible: false, kind: 'yeargoal', label: 'Meta do ano' });
    $('[data-sa="save"]', w).addEventListener('click', () => {
      const tg = Math.round(Number($('[data-ref="target"]', w).value));
      if (!(tg >= 1 && tg <= 366)) { $('[data-ref="error"]', w).textContent = 'Informe uma meta entre 1 e 366.'; return; }
      if (!data.goals.periods.some(p => p.id === String(y))) data.goals.periods.push(C.makeYearPeriod(y, tg));
      data.goals.periods.sort((a, b) => a.start.localeCompare(b.start));
      closeSheet(w); persist(); toast('Bora! Meta de ' + y + ': ' + tg);
    });
  }

  // ---------- Backup ----------
  async function exportBackup() {
    const t = today();
    const stamp = new Date().toISOString();
    const out = JSON.parse(JSON.stringify(data));
    out.settings.lastBackupAt = stamp;
    const name = S.backupFileName(t);
    const json = S.serialize(out);
    try {
      const file = new File([json], name, { type: 'application/json' });
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      data.settings.lastBackupAt = stamp;
      persist();
      toast('Backup exportado');
    } catch (e) {
      if (e && e.name === 'AbortError') return; // o usuário fechou a folha de compartilhamento
      console.warn(e);
      toast('Não foi possível exportar o backup');
    }
  }

  async function importBackupFile(file) {
    let obj;
    try { obj = JSON.parse(await file.text()); }
    catch (e) { infoSheet('Arquivo inválido', 'Não consegui ler este arquivo. Escolha um backup .json exportado pelo Bolk.'); return; }
    const r = S.validateBackup(obj);
    if (!r.ok) { infoSheet('Backup inválido', esc(r.error)); return; }
    const s = r.summary;
    const desc = C.plural(s.count, 'treino', 'treinos') + (s.count ? ', de ' + C.fmtCompact(s.from) + ' a ' + C.fmtCompact(s.to) : '');
    const ok = await confirmSheet({
      title: 'Importar backup?',
      html: 'Este backup tem <b>' + esc(desc) + '</b>.<br>Ele vai <b>substituir</b> todos os dados atuais deste aparelho (' + C.plural(data.workouts.length, 'treino', 'treinos') + ').',
      ok: 'Substituir dados', danger: true
    });
    if (!ok) return;
    data = r.data;
    ui.statsPeriodId = null;
    persist();
    toast('Backup importado');
    checkYearGoal();
  }

  // ---------- Abas ----------
  const TABS = ['inicio', 'calendario', 'estatisticas', 'ajustes'];
  function renderActive() {
    ui.renderedDay = today();
    if (ui.tab === 'inicio') renderHome();
    else if (ui.tab === 'calendario') renderCalendar();
    else if (ui.tab === 'estatisticas') renderStats();
    else renderSettings();
  }
  function setTab(tab, keepScroll) {
    if (TABS.indexOf(tab) < 0) return;
    ui.tab = tab;
    for (const t of TABS) {
      $('#tab-' + t).hidden = t !== tab;
      const b = $('.tabbar [data-tab="' + t + '"]');
      if (t === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    $('#fab').hidden = !(tab === 'inicio' || tab === 'calendario');
    renderActive();
    if (!keepScroll) window.scrollTo(0, 0);
  }

  // ---------- Eventos globais ----------
  const actions = {
    'tab': b => setTab(b.dataset.tab),
    'new-workout': () => openWorkoutSheet({}),
    'edit': b => { const w = data.workouts.find(x => x.id === b.dataset.id); if (w) openWorkoutSheet({ workout: w }); },
    'day': b => openDaySheet(b.dataset.date),
    'goto-backup': () => { setTab('ajustes'); const el = $('#backup'); if (el) el.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' }); },
    'goto-settings': () => setTab('ajustes'),
    'cal-mode': b => { ui.calMode = b.dataset.mode; renderCalendar(); },
    'cal-prev': () => { const r = C.addMonths(ui.calY, ui.calM, -1); ui.calY = r.y; ui.calM = r.m; renderCalendar(); },
    'cal-next': () => { const r = C.addMonths(ui.calY, ui.calM, 1); ui.calY = r.y; ui.calM = r.m; renderCalendar(); },
    'year-prev': () => { ui.calYear--; renderCalendar(); },
    'year-next': () => { ui.calYear++; renderCalendar(); },
    'open-month': b => { ui.calY = Number(b.dataset.y); ui.calM = Number(b.dataset.m); ui.calMode = 'mes'; renderCalendar(); window.scrollTo(0, 0); },
    'stats-period': b => { ui.statsPeriodId = b.dataset.id; renderStats(); },
    'wk-minus': () => { if (data.goals.weeklyTarget > 1) { data.goals.weeklyTarget--; persist(); } },
    'wk-plus': () => { if (data.goals.weeklyTarget < 7) { data.goals.weeklyTarget++; persist(); } },
    'add-year': () => openAddYearSheet(),
    'del-period': async b => {
      const p = data.goals.periods.find(x => x.id === b.dataset.id);
      if (!p) return;
      const ok = await confirmSheet({ title: 'Remover meta?', html: 'A meta de <b>' + esc(p.label) + '</b> será removida. Seus treinos continuam salvos.', ok: 'Remover', danger: true });
      if (!ok) return;
      data.goals.periods = data.goals.periods.filter(x => x.id !== p.id);
      persist(); toast('Meta removida');
    },
    'edit-cat': b => openCategorySheet(data.categories.find(c => c.id === b.dataset.id)),
    'new-cat': () => openCategorySheet(null),
    'export': () => exportBackup(),
    'import': () => { const i = $('#import-file'); if (i) { i.value = ''; i.click(); } }
  };

  function bindGlobal() {
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-action]');
      if (!b || b.disabled) return;
      if (b.closest('.sheet-wrap')) return; // sheets cuidam dos próprios botões
      const fn = actions[b.dataset.action];
      if (fn) fn(b, e);
    });
    document.addEventListener('change', e => {
      const el = e.target;
      if (el.id === 'import-file' && el.files && el.files[0]) importBackupFile(el.files[0]);
      else if (el.dataset && el.dataset.period) {
        const p = data.goals.periods.find(x => x.id === el.dataset.period);
        const n = Math.round(Number(el.value));
        if (p && n >= 1 && n <= 3660) { p.target = n; persist(); toast('Meta de ' + p.label + ': ' + n); }
        else if (p) el.value = p.target;
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && sheets.length && sheets[sheets.length - 1]._dismissible) closeSheet();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onMaybeNewDay(true);
    });
    setInterval(() => onMaybeNewDay(false), 60000);
  }

  function onMaybeNewDay(force) {
    if (force || ui.renderedDay !== today()) {
      if (!sheets.length) renderActive();
      checkYearGoal();
    }
  }

  // ---------- Service worker ----------
  let appVersion = '—';
  function setupSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').then(reg => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(e => console.warn('SW', e));
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      readVersion();
      if (!hadController || reloaded || sheets.length) return;
      reloaded = true;
      location.reload();
    });
    readVersion();
  }
  function readVersion() {
    if (!window.caches) return;
    caches.keys().then(keys => {
      const k = keys.filter(x => x.indexOf('bolk-') === 0).sort().pop();
      if (k) {
        appVersion = k.replace('bolk-', '');
        const el = $('#app-version');
        if (el) el.textContent = appVersion;
      }
    }).catch(() => {});
  }

  // ---------- Início ----------
  function init() {
    injectPaletteCSS();
    bindGlobal();
    setTab('inicio');
    S.requestPersist();
    setupSW();
    checkYearGoal();
    document.documentElement.classList.add('ready');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
