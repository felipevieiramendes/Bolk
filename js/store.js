/*
 * Bolk · store.js
 * Guarda os dados no próprio aparelho (localStorage), cria os dados iniciais,
 * migra versões antigas e valida arquivos de backup.
 */
(function (global) {
  'use strict';
  const C = global.Bolk.core;
  const KEY = 'bolk-data';
  const DATA_VERSION = 1;

  function uuid() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID();
    const b = new Uint8Array(16);
    (global.crypto || { getRandomValues: a => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function defaults() {
    return {
      version: DATA_VERSION,
      workouts: [],
      categories: [
        { id: 'musculacao', name: 'Musculação', color: 'figo', archived: false },
        { id: 'cardio', name: 'Cardio', color: 'verde', archived: false },
        { id: 'pilates', name: 'Pilates', color: 'caramelo', archived: false }
      ],
      goals: {
        weeklyTarget: 3,
        periods: [
          { id: '2026-12', label: 'Dezembro 2026', start: '2026-12-01', end: '2026-12-31', target: 9 },
          { id: '2027', label: '2027', start: '2027-01-01', end: '2027-12-31', target: 144 }
        ]
      },
      settings: { lastBackupAt: null }
    };
  }

  /**
   * Leva qualquer versão conhecida para a atual e completa campos ausentes.
   * Quando existir a versão 2, acrescente aqui: if (d.version === 1) { ...; d.version = 2; }
   */
  function migrate(d) {
    const base = defaults();
    if (!d || typeof d !== 'object') return base;
    const out = {
      version: DATA_VERSION,
      workouts: Array.isArray(d.workouts) ? d.workouts : [],
      categories: Array.isArray(d.categories) && d.categories.length ? d.categories : base.categories,
      goals: d.goals && typeof d.goals === 'object' ? d.goals : base.goals,
      settings: Object.assign({}, base.settings, d.settings || {})
    };
    if (!Array.isArray(out.goals.periods)) out.goals.periods = base.goals.periods;
    out.goals.weeklyTarget = clampInt(out.goals.weeklyTarget, 1, 7, 3);
    out.categories = out.categories.map(c => ({
      id: String(c.id), name: String(c.name || 'Sem nome'),
      color: C.PALETTE[c.color] ? c.color : 'figo', archived: !!c.archived
    }));
    out.workouts = out.workouts.map(w => ({
      id: String(w.id || uuid()), date: w.date, categoryId: String(w.categoryId),
      durationMin: clampInt(w.durationMin, 1, 1440, 60),
      createdAt: w.createdAt || new Date().toISOString(),
      updatedAt: w.updatedAt || w.createdAt || new Date().toISOString()
    })).filter(w => C.isISO(w.date));
    // Garante que todo treino aponte para uma categoria existente.
    const ids = new Set(out.categories.map(c => c.id));
    for (const w of out.workouts) {
      if (!ids.has(w.categoryId)) {
        out.categories.push({ id: w.categoryId, name: w.categoryId, color: 'areia', archived: true });
        ids.add(w.categoryId);
      }
    }
    out.goals.periods = out.goals.periods
      .filter(p => p && C.isISO(p.start) && C.isISO(p.end) && p.start <= p.end)
      .map(p => ({ id: String(p.id), label: String(p.label || p.id), start: p.start, end: p.end, target: clampInt(p.target, 1, 3660, 1) }))
      .sort((a, b) => a.start.localeCompare(b.start));
    return out;
  }

  function clampInt(v, min, max, fallback) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function load() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (!raw) return defaults();
      return migrate(JSON.parse(raw));
    } catch (e) {
      console.warn('Bolk: não consegui ler os dados salvos', e);
      return defaults();
    }
  }

  /** Retorna true se salvou. */
  function save(data) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      console.warn('Bolk: não consegui salvar', e);
      return false;
    }
  }

  async function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
        if (!already) await navigator.storage.persist();
      }
    } catch (e) { /* sem suporte: tudo bem */ }
  }

  /**
   * Confere se um objeto (vindo de um arquivo de backup) tem o formato do Bolk.
   * Retorna { ok: true, data, summary } ou { ok: false, error }.
   */
  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: 'O arquivo não é um backup do Bolk.' };
    if (typeof obj.version !== 'number') return { ok: false, error: 'Backup sem número de versão.' };
    if (obj.version > DATA_VERSION) return { ok: false, error: 'Este backup é de uma versão mais nova do Bolk. Atualize o app.' };
    if (!Array.isArray(obj.workouts)) return { ok: false, error: 'Backup sem a lista de treinos.' };
    if (!Array.isArray(obj.categories)) return { ok: false, error: 'Backup sem a lista de categorias.' };
    if (!obj.goals || !Array.isArray(obj.goals.periods)) return { ok: false, error: 'Backup sem as metas.' };
    for (const w of obj.workouts) {
      if (!w || !C.isISO(w.date) || typeof w.categoryId !== 'string' || !(Number(w.durationMin) > 0)) {
        return { ok: false, error: 'Há um treino com dados inválidos no backup.' };
      }
    }
    const data = migrate(JSON.parse(JSON.stringify(obj)));
    const dates = data.workouts.map(w => w.date).sort();
    return {
      ok: true, data,
      summary: { count: data.workouts.length, from: dates[0] || null, to: dates[dates.length - 1] || null }
    };
  }

  function backupFileName(todayIso) { return 'bolk-backup-' + todayIso + '.json'; }
  function serialize(data) { return JSON.stringify(data, null, 2); }

  global.Bolk.store = { KEY, DATA_VERSION, uuid, defaults, migrate, load, save, requestPersist, validateBackup, backupFileName, serialize };
})(typeof window !== 'undefined' ? window : globalThis);
