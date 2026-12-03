import { esc, num, toast, brDate, $, $$ } from './dom.js';
import { logTraining, LIFT_MAP } from '../core/state.js';

let exercises = null;
let selected = null;
let query = '';
let muscle = '';
let custom = [];

async function loadExercises() {
  if (exercises) return exercises;
  const res = await fetch('./js/data/exercises.json');
  if (!res.ok) throw new Error(`Falha ao carregar exercícios (${res.status})`);
  exercises = await res.json();
  return exercises;
}

const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export async function renderTraining(ctx, root) {
  root.innerHTML = '<div class="window"><p class="muted">Carregando exercícios…</p></div>';
  try { await loadExercises(); } catch (e) {
    console.error('[kage]', e);
    root.innerHTML = `<div class="window danger"><p>${esc(e.message)}</p></div>`;
    return;
  }
  custom = ctx.state.customExercises || [];
  draw(ctx, root);
}

function allExercises() { return [...custom, ...exercises]; }

function draw(ctx, root) {
  const today = ctx.today();
  const muscles = [...new Set(exercises.flatMap(e => e.mus))].sort();
  const q = norm(query);
  const list = allExercises()
    .filter(e => (!muscle || e.mus.includes(muscle)) && (!q || norm(e.pt).includes(q) || norm(e.en).includes(q)))
    .slice(0, 40);
  const recent = ctx.state.trainingLog.slice(-12).reverse();

  root.innerHTML = `
    ${selected ? formHtml(selected) : ''}
    <div class="window">
      <div class="window-title">Registrar treino</div>
      <input id="q" placeholder="Buscar exercício (ex.: supino, rosca, squat)" value="${esc(query)}">
      <div class="chips" style="margin-top:8px"><span class="chip ${!muscle ? 'on' : ''}" data-m="">Todos</span>${muscles.map(m => `<span class="chip ${muscle === m ? 'on' : ''}" data-m="${esc(m)}">${esc(m)}</span>`).join('')}</div>
      <div style="margin-top:8px">${list.map(e => `
        <div class="list-item ex-item" data-id="${esc(e.id)}">
          <div>${esc(e.pt)}${LIFT_MAP[e.id] ? ' <span class="badge info">conta p/ Rank</span>' : ''}</div>
          <div class="en">${esc(e.en)} · ${esc(e.eq)} · ${esc(e.mus.join(', '))}</div>
        </div>`).join('') || '<p class="muted">Nada encontrado.</p>'}</div>
      <details style="margin-top:10px"><summary>Cadastrar exercício próprio</summary>
        <label>Nome</label><input id="cName" placeholder="Ex.: Supino no crossover">
        <label>Grupo muscular</label><select id="cMus">${muscles.map(m => `<option>${esc(m)}</option>`).join('')}</select>
        <label><input type="checkbox" id="cCardio" style="width:auto"> É cardio (tempo/distância)</label>
        <button class="small" id="cAdd" style="margin-top:8px">Adicionar</button>
      </details>
    </div>
    <div class="window">
      <div class="window-title">Últimos registros</div>
      ${recent.map(l => `<div class="list-item"><div class="row between"><b>${esc(l.name)}</b><span class="small muted">${brDate(l.date)}</span></div>
        <div class="small muted">${l.sets && l.sets.length ? l.sets.map(x => `${x.kg} kg × ${x.reps}`).join(' · ') : ''}${l.cardio ? `${l.cardio.min} min${l.cardio.km ? ` · ${l.cardio.km} km` : ''}` : ''}</div></div>`).join('') || '<p class="muted small">Nenhum treino registrado ainda.</p>'}
    </div>`;

  const qi = $('#q', root);
  qi.addEventListener('input', () => { query = qi.value; const pos = qi.selectionStart; draw(ctx, root); const n = $('#q', root); n.focus(); n.setSelectionRange(pos, pos); });
  $$('[data-m]', root).forEach(c => c.addEventListener('click', () => { muscle = c.dataset.m; draw(ctx, root); }));
  $$('.ex-item', root).forEach(el => el.addEventListener('click', () => {
    selected = allExercises().find(e => e.id === el.dataset.id);
    draw(ctx, root);
    window.scrollTo(0, 0);
  }));
  $('#cAdd', root).onclick = () => {
    const name = $('#cName', root).value.trim();
    if (!name) return toast('Informe o nome.');
    const ex = { id: `custom_${Date.now()}`, pt: name, en: 'personalizado', cat: $('#cCardio', root).checked ? 'Cardio' : 'Força', eq: 'Outro', mus: [$('#cMus', root).value], lvl: '' };
    ctx.set({ ...ctx.state, customExercises: [...(ctx.state.customExercises || []), ex] });
    custom = ctx.state.customExercises;
    selected = ex;
    draw(ctx, root);
  };
  if (selected) bindForm(ctx, root, today);
}

function isCardio(e) { return e.cat === 'Cardio'; }

function formHtml(e) {
  const cardio = isCardio(e);
  const dumbbell = LIFT_MAP[e.id] === 'supino_halteres';
  return `
    <div class="window violet">
      <div class="window-title">${esc(e.pt)}</div>
      ${cardio ? `
        <div class="field-row"><div><label>Tempo (min)</label><input id="cMin" inputmode="decimal"></div><div><label>Distância (km, opcional)</label><input id="cKm" inputmode="decimal"></div></div>
        <p class="small muted">Corridas com 12 min ou mais e distância informada atualizam a sua estimativa de Cooper.</p>`
      : `
        <p class="small muted">${dumbbell ? 'Carga por halter. ' : ''}Uma linha por série.</p>
        <div id="sets">${setRow()}${setRow()}${setRow()}</div>
        <button class="small" id="addSet">+ Série</button>`}
      <div class="errors" id="tErr"></div>
      <div class="row between" style="margin-top:10px"><button id="tCancel">Cancelar</button><button class="primary" id="tSave">Salvar</button></div>
    </div>`;
}

function setRow() {
  return '<div class="field-row set" style="margin-bottom:6px"><input class="kg" inputmode="decimal" placeholder="kg"><input class="reps" inputmode="numeric" placeholder="reps"></div>';
}

function bindForm(ctx, root, today) {
  const e = selected;
  $('#tCancel', root).onclick = () => { selected = null; draw(ctx, root); };
  const add = $('#addSet', root);
  if (add) add.onclick = () => $('#sets', root).insertAdjacentHTML('beforeend', setRow());
  $('#tSave', root).onclick = () => {
    const err = $('#tErr', root);
    const entry = { date: today, exerciseId: e.id, name: e.pt };
    if (isCardio(e)) {
      const min = num($('#cMin', root)), km = num($('#cKm', root));
      if (!(min > 0 && min <= 600)) { err.textContent = 'Tempo entre 1 e 600 min.'; return; }
      if (km !== undefined && !(km > 0 && km <= 100)) { err.textContent = 'Distância entre 0 e 100 km.'; return; }
      entry.cardio = { min, km: km || 0 };
      entry.sets = [];
    } else {
      const sets = [];
      for (const row of $$('.set', root)) {
        const kg = num($('.kg', row)), reps = num($('.reps', row));
        if (kg === undefined && reps === undefined) continue;
        const bodyweight = e.eq === 'Peso corporal';
        const k = kg === undefined && bodyweight ? 0 : kg;
        if (!(k >= 0 && k <= 500) || !(Number.isInteger(reps) && reps >= 1 && reps <= 200)) { err.textContent = 'Cada série: carga 0–500 kg e repetições 1–200.'; return; }
        sets.push({ kg: k, reps });
      }
      if (!sets.length) { err.textContent = 'Informe ao menos uma série.'; return; }
      entry.sets = sets;
    }
    const before = { ...ctx.state.scores };
    ctx.set(logTraining(ctx.state, entry));
    const up = ['forca', 'resistencia'].filter(d => ctx.state.scores[d] > before[d]);
    toast(up.length ? 'Treino salvo. Sua nota subiu!' : 'Treino salvo.');
    selected = null;
    draw(ctx, root);
  };
}
