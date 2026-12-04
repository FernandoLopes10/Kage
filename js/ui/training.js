import { WEEK_ORDER, esc, num, toast, brDate, $, $$, WEEKDAYS } from './dom.js';
import { icon } from './icons.js';
import { addDays, weekStart, LIFT_MAP } from '../core/state.js';
import { createFicha, updateFicha, deleteFicha, suggestedFicha, lastSets, saveWorkout, deleteWorkout, weekSummary, MAX_BACKDATE_DAYS } from '../core/workouts.js';
import { weekdayOf } from '../core/missions.js';

let exercises = null;
let view = 'day';          // day | editor | ficha | picker
let selDate = null;
let weekOf = null;
let editor = null;         // { date, time, fichaId, entries: [{ exId, name, cardio:bool, sets:[{kg,reps}], cmin, ckm }] }
let ficha = null;          // { id, name, weekdays, exercises:[{exId,name,sets,reps}] }
let picker = { back: 'editor', query: '', muscle: '' };

async function loadExercises() {
  if (exercises) return exercises;
  const res = await fetch('./js/data/exercises.json');
  if (!res.ok) throw new Error(`Falha ao carregar exercícios (${res.status})`);
  exercises = await res.json();
  return exercises;
}

const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const fmtSets = sets => sets.map(x => `${String(x.kg).replace('.', ',')}×${x.reps}`).join(' · ');
const topKg = sets => (sets && sets.length ? Math.max(...sets.map(x => x.kg || 0)) : 0);

function allExercises(ctx) { return [...(ctx.state.customExercises || []), ...exercises]; }
function exById(ctx, id) { return allExercises(ctx).find(e => e.id === id); }
function isCardioEx(ctx, id) { const e = exById(ctx, id); return !!e && e.cat === 'Cardio'; }

export async function renderTraining(ctx, root) {
  root.innerHTML = '<div class="card"><p class="muted">Carregando exercícios…</p></div>';
  try { await loadExercises(); } catch (e) {
    console.error('[kage]', e);
    root.innerHTML = `<div class="window danger"><div class="window-title">Erro</div><p>${esc(e.message)}</p></div>`;
    return;
  }
  const today = ctx.today();
  if (!selDate || selDate > today) selDate = today;
  if (!weekOf) weekOf = weekStart(today);
  draw(ctx, root);
}

function draw(ctx, root) {
  if (view === 'editor' && editor) return drawEditor(ctx, root);
  if (view === 'ficha' && ficha) return drawFicha(ctx, root);
  if (view === 'picker') return drawPicker(ctx, root);
  view = 'day';
  return drawDay(ctx, root);
}

// ---------------- semana / dia ----------------
function drawDay(ctx, root) {
  const s = ctx.state;
  const today = ctx.today();
  const days = weekSummary(s, weekOf);
  const minDate = addDays(today, -MAX_BACKDATE_DAYS);
  const dayWs = days.find(d => d.date === selDate);
  const workouts = dayWs ? dayWs.workouts : (s.workouts || []).filter(w => w.date === selDate);
  const canLog = selDate <= today && selDate >= minDate;
  const fichas = s.fichas || [];

  root.innerHTML = `
    <div class="page-head">
      <h1 class="page-title">Treino</h1>
      <div class="row between page-sub">
        <button class="icon small" id="wPrev" aria-label="Semana anterior">${icon('chevL')}</button>
        <span>Semana ${brDate(days[0].date).slice(0, 5)} – ${brDate(days[6].date).slice(0, 5)}</span>
        <button class="icon small" id="wNext" aria-label="Próxima semana" ${weekOf >= weekStart(today) ? 'disabled' : ''}>${icon('chevR')}</button>
      </div>
    </div>
    <div class="week">${days.map(d => {
      const wd = weekdayOf(d.date);
      const rest = s.settings.restDays[d.date];
      const cls = [d.date === selDate ? 'sel' : '', d.workouts.length ? 'has' : '', rest ? 'rest' : '', d.date > today ? 'future' : ''].join(' ');
      return `<div class="wd ${cls}" data-day="${d.date}"><div class="n">${WEEKDAYS[wd]}</div><div class="d">${d.date.slice(8)}</div><div class="dot"></div></div>`;
    }).join('')}</div>

    <div class="card">
      <div class="window-title"><span>${selDate === today ? 'Hoje' : brDate(selDate)}</span><b>${workouts.length} treino${workouts.length === 1 ? '' : 's'}</b></div>
      ${workouts.map(w => `
        <div class="wk">
          <div class="row between"><b>${esc(w.time)} · ${esc(w.fichaName)}</b><button class="icon small danger" data-delw="${w.id}" aria-label="Excluir treino">${icon('trash')}</button></div>
          ${w.entries.map(e => `<div class="small muted">${esc(e.name)}: ${e.sets.length ? fmtSets(e.sets) : ''}${e.cardio ? `${e.cardio.min} min${e.cardio.km ? ` · ${String(e.cardio.km).replace('.', ',')} km` : ''}` : ''}</div>`).join('')}
        </div>`).join('') || `<p class="muted small">${s.settings.restDays[selDate] ? 'Dia de descanso declarado.' : 'Nenhum treino registrado neste dia.'}</p>`}
      ${canLog ? `<button class="primary block" id="newW" style="margin-top:10px">${icon('plus')} Registrar treino</button>`
        : `<p class="small muted">Só dá para registrar treinos de até ${MAX_BACKDATE_DAYS} dias atrás.</p>`}
    </div>

    <div class="card">
      <div class="window-title"><span>Minhas fichas</span><b>${fichas.length}</b></div>
      ${fichas.map(f => `
        <div class="list-item row between">
          <div class="grow"><b>${esc(f.name)}</b><div class="small muted">${f.exercises.length} exercício${f.exercises.length === 1 ? '' : 's'}${f.weekdays.length ? ` · sugerida: ${f.weekdays.map(d => WEEKDAYS[d]).join(', ')}` : ''}</div></div>
          <button class="icon small" data-editf="${f.id}" aria-label="Editar ficha">${icon('edit')}</button>
        </div>`).join('') || '<p class="muted small">Crie fichas (ex.: Ficha A — Peito e Tríceps) para registrar o treino com poucos toques.</p>'}
      <button class="block" id="newF" style="margin-top:10px">${icon('plus')} Nova ficha</button>
    </div>`;

  $('#wPrev', root).onclick = () => { weekOf = addDays(weekOf, -7); draw(ctx, root); };
  $('#wNext', root).onclick = () => { if (weekOf < weekStart(today)) { weekOf = addDays(weekOf, 7); draw(ctx, root); } };
  $$('[data-day]', root).forEach(el => el.addEventListener('click', () => {
    if (el.dataset.day > today) return;
    selDate = el.dataset.day; draw(ctx, root);
  }));
  $$('[data-delw]', root).forEach(b => b.addEventListener('click', () => {
    if (!confirm('Excluir este treino? As notas já conquistadas não caem.')) return;
    ctx.set(deleteWorkout(ctx.state, b.dataset.delw), 'Treino excluído.');
    draw(ctx, root);
  }));
  const nw = $('#newW', root);
  if (nw) nw.onclick = () => { startEditor(ctx, selDate); draw(ctx, root); window.scrollTo(0, 0); };
  $('#newF', root).onclick = () => { ficha = { id: null, name: '', weekdays: [], exercises: [] }; view = 'ficha'; draw(ctx, root); window.scrollTo(0, 0); };
  $$('[data-editf]', root).forEach(b => b.addEventListener('click', () => {
    const f = ctx.state.fichas.find(x => x.id === b.dataset.editf);
    ficha = JSON.parse(JSON.stringify(f)); view = 'ficha'; draw(ctx, root); window.scrollTo(0, 0);
  }));
}

// ---------------- editor de treino ----------------
function entryFor(ctx, exId, name, fichaId, target) {
  const cardio = isCardioEx(ctx, exId);
  const last = cardio ? null : lastSets(ctx.state, exId, fichaId);
  const sets = last ? last.map(x => ({ ...x }))
    : Array.from({ length: target ? target.sets : 3 }, () => ({ kg: '', reps: target ? target.reps : '' }));
  return { exId, name, cardio, sets, last, cmin: '', ckm: '' };
}

function buildEntries(ctx, fichaId) {
  const f = (ctx.state.fichas || []).find(x => x.id === fichaId);
  return f ? f.exercises.map(e => entryFor(ctx, e.exId, e.name, f.id, e)) : [];
}

function startEditor(ctx, date) {
  const sug = suggestedFicha(ctx.state, date);
  editor = { date, time: nowHHMM(), fichaId: sug ? sug.id : '', entries: [] };
  editor.entries = buildEntries(ctx, editor.fichaId);
  view = 'editor';
}

function syncEditor(root) {
  if (!editor) return;
  const t = $('#wTime', root); if (t) editor.time = t.value;
  editor.entries.forEach((e, i) => {
    if (e.cardio) {
      const m = $(`[data-cmin="${i}"]`, root), k = $(`[data-ckm="${i}"]`, root);
      if (m) e.cmin = m.value; if (k) e.ckm = k.value;
    } else {
      e.sets = $$(`[data-set="${i}"]`, root).map(row => ({ kg: $('.kg', row).value, reps: $('.reps', row).value }));
    }
  });
}

function diffLabel(e) {
  if (e.cardio || !e.last) return '';
  const now = Math.max(0, ...e.sets.map(x => Number(String(x.kg).replace(',', '.')) || 0));
  const prev = topKg(e.last);
  if (!now || !prev || now === prev) return '';
  const d = Math.round((now - prev) * 10) / 10;
  return `<span class="${d > 0 ? 'up' : 'down'}"> ${d > 0 ? '+' : ''}${String(d).replace('.', ',')} kg</span>`;
}

function drawEditor(ctx, root) {
  const fichas = ctx.state.fichas || [];
  const sug = suggestedFicha(ctx.state, editor.date);
  root.innerHTML = `
    <div class="page-head">
      <div class="kicker">Registrar treino</div>
      <h1 class="page-title">${WEEKDAYS[weekdayOf(editor.date)]}, ${brDate(editor.date).slice(0, 5)}</h1>
    </div>
    <div class="card">
      <div class="field-row">
        <div><label for="wFicha">Ficha</label><select id="wFicha">
          <option value="">Treino livre</option>
          ${fichas.map(f => `<option value="${f.id}" ${f.id === editor.fichaId ? 'selected' : ''}>${esc(f.name)}${sug && sug.id === f.id ? ' (sugerida)' : ''}</option>`).join('')}
        </select></div>
        <div><label for="wTime">Horário</label><input id="wTime" type="time" value="${esc(editor.time)}"></div>
      </div>
    </div>
    <div class="card">
      <div class="window-title"><span>Exercícios</span><b>${editor.entries.length}</b></div>
      ${editor.entries.map((e, i) => `
        <div class="ex">
          <div class="ex-head"><b>${esc(e.name)}</b><button class="icon small" data-rmex="${i}" aria-label="Tirar exercício">${icon('x')}</button></div>
          ${e.cardio ? `
            <div class="field-row" style="margin-top:6px"><input data-cmin="${i}" inputmode="decimal" placeholder="minutos" value="${esc(e.cmin)}"><input data-ckm="${i}" inputmode="decimal" placeholder="km (opcional)" value="${esc(e.ckm)}"></div>`
          : `
            <div class="ex-last" data-last="${i}">${e.last ? `Última: ${fmtSets(e.last)}${diffLabel(e)}` : 'Primeira vez com este exercício'}${LIFT_MAP[e.exId] === 'supino_halteres' ? ' · carga por halter' : ''}</div>
            ${e.sets.map((x, j) => `<div class="set" data-set="${i}"><span class="k">S${j + 1}</span><input class="kg" inputmode="decimal" placeholder="kg" value="${esc(x.kg)}"><input class="reps" inputmode="numeric" placeholder="reps" value="${esc(x.reps)}"></div>`).join('')}
            <div class="row" style="margin-top:8px"><button class="small" data-addset="${i}">${icon('plus')} Série</button>${e.sets.length > 1 ? `<button class="small" data-rmset="${i}">− Série</button>` : ''}</div>`}
        </div>`).join('') || '<p class="muted small">Escolha uma ficha ou adicione exercícios.</p>'}
      <button class="block" id="addEx" style="margin-top:10px">${icon('plus')} Exercício</button>
    </div>
    <div class="errors" id="wErr"></div>
    <div class="row between"><button id="wCancel">Cancelar</button><button class="primary" id="wSave">Salvar treino</button></div>`;

  $('#wFicha', root).onchange = ev => {
    syncEditor(root);
    const had = editor.entries.some(e => e.sets.some(x => x.kg !== '' && x.kg !== undefined));
    if (had && !confirm('Trocar a ficha descarta o que você já preencheu. Continuar?')) { ev.target.value = editor.fichaId; return; }
    editor.fichaId = ev.target.value;
    editor.entries = buildEntries(ctx, editor.fichaId);
    draw(ctx, root);
  };
  $$('.set input', root).forEach(inp => inp.addEventListener('input', () => {
    syncEditor(root);
    const i = Number(inp.closest('.set').dataset.set);
    const e = editor.entries[i];
    const el = $(`[data-last="${i}"]`, root);
    if (el && e.last) el.innerHTML = `Última: ${fmtSets(e.last)}${diffLabel(e)}`;
  }));
  $$('[data-addset]', root).forEach(b => b.addEventListener('click', () => {
    syncEditor(root);
    const e = editor.entries[Number(b.dataset.addset)];
    const prev = e.sets[e.sets.length - 1] || { kg: '', reps: '' };
    e.sets.push({ ...prev });
    draw(ctx, root);
  }));
  $$('[data-rmset]', root).forEach(b => b.addEventListener('click', () => { syncEditor(root); editor.entries[Number(b.dataset.rmset)].sets.pop(); draw(ctx, root); }));
  $$('[data-rmex]', root).forEach(b => b.addEventListener('click', () => { syncEditor(root); editor.entries.splice(Number(b.dataset.rmex), 1); draw(ctx, root); }));
  $('#addEx', root).onclick = () => { syncEditor(root); picker = { back: 'editor', query: '', muscle: '' }; view = 'picker'; draw(ctx, root); window.scrollTo(0, 0); };
  $('#wCancel', root).onclick = () => { editor = null; view = 'day'; draw(ctx, root); };
  $('#wSave', root).onclick = () => {
    syncEditor(root);
    const err = $('#wErr', root);
    const entries = [];
    for (const e of editor.entries) {
      if (e.cardio) {
        const min = num({ value: e.cmin }), km = num({ value: e.ckm });
        if (min === undefined) continue;
        if (!(min > 0 && min <= 600)) { err.textContent = `${e.name}: tempo entre 1 e 600 min.`; return; }
        entries.push({ exId: e.exId, name: e.name, sets: [], cardio: { min, km: km || 0 } });
      } else {
        const bodyweight = (exById(ctx, e.exId) || {}).eq === 'Peso corporal';
        const sets = [];
        for (const x of e.sets) {
          const kg = num({ value: x.kg }), reps = num({ value: x.reps });
          if (reps === undefined && kg === undefined) continue;
          if (kg === undefined && !bodyweight) continue; // série sugerida pela ficha e não feita
          const k = kg === undefined ? 0 : kg;
          if (!(k >= 0 && k <= 500) || !(Number.isInteger(reps) && reps >= 1 && reps <= 200)) { err.textContent = `${e.name}: cada série precisa de carga (0–500 kg) e repetições (1–200).`; return; }
          sets.push({ kg: k, reps });
        }
        if (sets.length) entries.push({ exId: e.exId, name: e.name, sets });
      }
    }
    const before = { ...ctx.state.scores };
    const r = saveWorkout(ctx.state, { date: editor.date, time: editor.time, fichaId: editor.fichaId || null, entries }, ctx.today());
    if (r.error) { err.textContent = r.error; return; }
    ctx.set(r.state);
    const up = ['forca', 'resistencia'].some(d => (ctx.state.scores[d] ?? -1) > (before[d] ?? -1));
    toast(up ? 'Treino salvo. Sua nota subiu!' : 'Treino salvo.');
    selDate = editor.date;
    editor = null;
    view = 'day';
    draw(ctx, root);
  };
}

// ---------------- ficha ----------------
function syncFicha(root) {
  if (!ficha) return;
  const n = $('#fName', root); if (n) ficha.name = n.value;
  ficha.weekdays = $$('.fwd.on', root).map(c => Number(c.dataset.d));
  ficha.exercises.forEach((e, i) => {
    const sets = $(`[data-fs="${i}"]`, root), reps = $(`[data-fr="${i}"]`, root);
    if (sets) e.sets = Number(sets.value) || 3;
    if (reps) e.reps = Number(reps.value) || 10;
  });
}

function drawFicha(ctx, root) {
  root.innerHTML = `
    <div class="page-head"><div class="kicker">${ficha.id ? 'Editar ficha' : 'Nova ficha'}</div><h1 class="page-title">${esc(ficha.name || 'Ficha')}</h1></div>
    <div class="card">
      <label for="fName">Nome</label><input id="fName" maxlength="40" placeholder="Ficha A — Peito e Tríceps" value="${esc(ficha.name)}">
      <label>Sugerir nos dias (opcional)</label>
      <div class="chips">${WEEK_ORDER.map(i => { const d = WEEKDAYS[i]; return `<span class="chip fwd ${ficha.weekdays.includes(i) ? 'on' : ''}" data-d="${i}">${d}</span>`; }).join('')}</div>
    </div>
    <div class="card">
      <div class="window-title"><span>Exercícios</span><b>séries × reps</b></div>
      ${ficha.exercises.map((e, i) => `
        <div class="ex row">
          <div class="grow"><b>${esc(e.name)}</b></div>
          <input data-fs="${i}" inputmode="numeric" value="${e.sets}" style="width:56px" aria-label="Séries">
          <span class="muted">×</span>
          <input data-fr="${i}" inputmode="numeric" value="${e.reps}" style="width:56px" aria-label="Repetições">
          <button class="icon small" data-up="${i}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon small" data-rmf="${i}" aria-label="Tirar">${icon('x')}</button>
        </div>`).join('') || '<p class="muted small">Adicione os exercícios desta ficha.</p>'}
      <button class="block" id="fAdd" style="margin-top:10px">${icon('plus')} Exercício</button>
    </div>
    <div class="errors" id="fErr"></div>
    <div class="row between">
      ${ficha.id ? '<button class="danger" id="fDel">Excluir</button>' : '<span></span>'}
      <div class="row"><button id="fCancel">Cancelar</button><button class="primary" id="fSave">Salvar ficha</button></div>
    </div>`;

  $$('.fwd', root).forEach(c => c.addEventListener('click', () => c.classList.toggle('on')));
  $$('[data-rmf]', root).forEach(b => b.addEventListener('click', () => { syncFicha(root); ficha.exercises.splice(Number(b.dataset.rmf), 1); draw(ctx, root); }));
  $$('[data-up]', root).forEach(b => b.addEventListener('click', () => {
    syncFicha(root);
    const i = Number(b.dataset.up);
    [ficha.exercises[i - 1], ficha.exercises[i]] = [ficha.exercises[i], ficha.exercises[i - 1]];
    draw(ctx, root);
  }));
  $('#fAdd', root).onclick = () => { syncFicha(root); picker = { back: 'ficha', query: '', muscle: '' }; view = 'picker'; draw(ctx, root); window.scrollTo(0, 0); };
  $('#fCancel', root).onclick = () => { ficha = null; view = 'day'; draw(ctx, root); };
  const del = $('#fDel', root);
  if (del) del.onclick = () => {
    if (!confirm('Excluir esta ficha? Os treinos já registrados continuam.')) return;
    ctx.set(deleteFicha(ctx.state, ficha.id), 'Ficha excluída.');
    ficha = null; view = 'day'; draw(ctx, root);
  };
  $('#fSave', root).onclick = () => {
    syncFicha(root);
    const data = { name: ficha.name, weekdays: ficha.weekdays, exercises: ficha.exercises };
    const r = ficha.id ? updateFicha(ctx.state, ficha.id, data) : createFicha(ctx.state, data);
    if (r.error) { $('#fErr', root).textContent = r.error; return; }
    ctx.set(r.state, 'Ficha salva.');
    ficha = null; view = 'day'; draw(ctx, root);
  };
}

// ---------------- seletor de exercício ----------------
function drawPicker(ctx, root) {
  const muscles = [...new Set(exercises.flatMap(e => e.mus))].sort();
  const q = norm(picker.query);
  const list = allExercises(ctx)
    .filter(e => (!picker.muscle || e.mus.includes(picker.muscle)) && (!q || norm(e.pt).includes(q) || norm(e.en).includes(q)))
    .slice(0, 40);
  root.innerHTML = `
    <div class="page-head"><div class="kicker">Adicionar exercício</div><h1 class="page-title">Exercícios</h1></div>
    <div class="card">
      <input id="pq" placeholder="Buscar (ex.: supino, rosca, squat)" value="${esc(picker.query)}">
      <div class="chips" style="margin-top:10px"><span class="chip ${!picker.muscle ? 'on' : ''}" data-m="">Todos</span>${muscles.map(m => `<span class="chip ${picker.muscle === m ? 'on' : ''}" data-m="${esc(m)}">${esc(m)}</span>`).join('')}</div>
      <div style="margin-top:8px">${list.map(e => `
        <div class="list-item ex-item" data-id="${esc(e.id)}">
          <div>${esc(e.pt)}${LIFT_MAP[e.id] ? ' <span class="badge info">conta p/ Rank</span>' : ''}</div>
          <div class="en">${esc(e.en)} · ${esc(e.eq)} · ${esc(e.mus.join(', '))}</div>
        </div>`).join('') || '<p class="muted">Nada encontrado.</p>'}</div>
      <details style="margin-top:12px"><summary>Cadastrar exercício próprio</summary>
        <label>Nome</label><input id="cName" placeholder="Supino no crossover">
        <label>Grupo muscular</label><select id="cMus">${muscles.map(m => `<option>${esc(m)}</option>`).join('')}</select>
        <label><input type="checkbox" id="cCardio"> É cardio (tempo/distância)</label>
        <button class="small" id="cAdd" style="margin-top:8px">Adicionar</button>
      </details>
    </div>
    <button class="block" id="pBack">Voltar</button>`;

  const qi = $('#pq', root);
  qi.addEventListener('input', () => { picker.query = qi.value; const pos = qi.selectionStart; draw(ctx, root); const n = $('#pq', root); n.focus(); n.setSelectionRange(pos, pos); });
  $$('[data-m]', root).forEach(c => c.addEventListener('click', () => { picker.muscle = c.dataset.m; draw(ctx, root); }));
  const pick = ex => {
    if (picker.back === 'ficha') ficha.exercises.push({ exId: ex.id, name: ex.pt, sets: 3, reps: 10 });
    else editor.entries.push(entryFor(ctx, ex.id, ex.pt, editor.fichaId || null, null));
    view = picker.back; draw(ctx, root);
  };
  $$('.ex-item', root).forEach(el => el.addEventListener('click', () => pick(allExercises(ctx).find(e => e.id === el.dataset.id))));
  $('#cAdd', root).onclick = () => {
    const name = $('#cName', root).value.trim();
    if (!name) return toast('Informe o nome.');
    const ex = { id: `custom_${Date.now()}`, pt: name.slice(0, 80), en: 'personalizado', cat: $('#cCardio', root).checked ? 'Cardio' : 'Força', eq: 'Outro', mus: [$('#cMus', root).value], lvl: '' };
    ctx.set({ ...ctx.state, customExercises: [...(ctx.state.customExercises || []), ex] });
    pick(ex);
  };
  $('#pBack', root).onclick = () => { view = picker.back; draw(ctx, root); };
}
