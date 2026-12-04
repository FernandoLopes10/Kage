import { WEEK_ORDER, esc, num, parseTime, $, $$, WEEKDAYS } from './dom.js';
import { LIFT_RATIOS, FOCUS_QUESTIONS, DISCIPLINE_QUESTIONS } from '../data/norms.js';
import { validateCalibration, normalizeAnswers } from '../core/scoring.js';
import { newState } from '../core/state.js';

const STEPS = ['Perfil', 'Força', 'Resistência', 'Foco', 'Disciplina', 'Rotina'];
const LIKERT = ['Discordo totalmente', 'Discordo', 'Neutro', 'Concordo', 'Concordo totalmente'];
const NEVER = 'Nunca fiz / não sei';

let draft = null;
const freshDraft = () => ({
  step: 0, hunterName: '', profile: {}, tests: {}, lifts: {}, never: {}, focus: [], disc: [],
  focusMin: undefined, trainDays: undefined, minutesPerDay: 60, gymDays: [1, 3, 5],
});

export function renderCalibration(ctx, root) {
  if (!draft) draft = freshDraft();
  const st = draft.step;
  root.innerHTML = `
    <div class="page-head">
      <div class="kicker">Despertar · ${st + 1}/${STEPS.length}</div>
      <h1 class="page-title">${STEPS[st]}</h1>
    </div>
    <div class="steps">${STEPS.map((_, i) => `<span class="${i <= st ? 'on' : ''}"></span>`).join('')}</div>
    <div class="card">
      <div id="stepBody">${stepBody(st)}</div>
      <div class="errors" id="errs"></div>
      <div class="row between" style="margin-top:14px">
        <button id="back" ${st === 0 ? 'disabled' : ''}>Voltar</button>
        <button class="primary" id="next">${st === STEPS.length - 1 ? 'Despertar' : 'Avançar'}</button>
      </div>
    </div>`;

  $$('.likert', root).forEach(el => el.addEventListener('click', ev => {
    const c = ev.target.closest('.chip'); if (!c) return;
    $$('.chip', el).forEach(x => x.classList.remove('on')); c.classList.add('on');
  }));
  $$('.gymday', root).forEach(c => c.addEventListener('click', () => c.classList.toggle('on')));
  $$('.chip.never', root).forEach(c => c.addEventListener('click', () => {
    c.classList.toggle('on');
    const block = c.closest('.test-block');
    block.classList.toggle('off', c.classList.contains('on'));
    if (c.classList.contains('on')) $$('input', block).forEach(i => { i.value = ''; });
  }));

  $('#back', root).onclick = () => { collect(root); draft.step--; renderCalibration(ctx, root); };
  $('#next', root).onclick = () => {
    const errs = collect(root);
    if (errs.length) { $('#errs', root).innerHTML = errs.map(esc).join('<br>'); return; }
    if (draft.step < STEPS.length - 1) { draft.step++; renderCalibration(ctx, root); window.scrollTo(0, 0); return; }
    finish(ctx);
  };
}

const val = v => (v === undefined || v === null ? '' : v);

function field(id, label, value, attrs = 'inputmode="decimal"') {
  return `<div><label for="${id}">${label}</label><input id="${id}" ${attrs} value="${val(value)}"></div>`;
}

/** Bloco de teste com a opção "Nunca fiz / não sei". */
function testBlock(key, title, inner, sub = '') {
  const off = !!draft.never[key];
  return `<div class="test-block ${off ? 'off' : ''}" data-test="${key}">
    <div class="test-head"><b>${title}${sub ? ` <span class="small muted">${sub}</span>` : ''}</b><span class="chip never ${off ? 'on' : ''}">${NEVER}</span></div>
    ${inner}</div>`;
}

function likert(name, questions, answers) {
  return questions.map((q, i) => `
    <div class="q"><div>${i + 1}. ${esc(q.q)}</div>
    <div class="likert" data-q="${name}-${i}">${LIKERT.map((l, v) => `<span class="chip ${answers[i] === v + 1 ? 'on' : ''}" data-v="${v + 1}" title="${l}">${v + 1}</span>`).join('')}</div></div>`).join('')
    + '<p class="small muted">1 = discordo totalmente · 5 = concordo totalmente</p>';
}

function stepBody(st) {
  const p = draft.profile, t = draft.tests;
  if (st === 0) return `
    <p class="muted small">Seus dados ajustam todas as comparações (as tabelas variam por idade e sexo).</p>
    ${field('hunter', 'Nome de caçador', esc(draft.hunterName), 'maxlength="24" autocomplete="nickname" placeholder="Seu nome ou apelido"')}
    <label>Sexo</label>
    <select id="sex"><option value="">Escolha</option><option value="M" ${p.sex === 'M' ? 'selected' : ''}>Masculino</option><option value="F" ${p.sex === 'F' ? 'selected' : ''}>Feminino</option></select>
    <div class="field-row">${field('age', 'Idade', p.age)}${field('weightKg', 'Peso (kg)', p.weightKg)}</div>
    <div class="field-row">${field('heightCm', 'Altura (cm)', p.heightCm)}${field('waistCm', 'Cintura (cm, opcional)', p.waistCm)}</div>`;
  if (st === 1) return `
    <p class="muted small">Uma série boa e recente de cada exercício (até 30 repetições). Se nunca fez, marque <b>${NEVER}</b>: o teste fica pendente, sem baixar sua nota, e vira uma missão de avaliação.</p>
    ${Object.entries(LIFT_RATIOS).map(([k, v]) => testBlock(k, esc(v.label), `<div class="field-row">${field(`kg_${k}`, 'Carga (kg)', draft.lifts[k]?.kg)}${field(`reps_${k}`, 'Repetições', draft.lifts[k]?.reps)}</div>`, v.pattern)).join('')}
    ${testBlock('pushups', 'Flexões até a falha', `<input id="pushups" inputmode="numeric" value="${val(t.pushups)}" placeholder="repetições">`, 'empurrar')}
    ${testBlock('pullups', 'Barras fixas até a falha', `<input id="pullups" inputmode="numeric" value="${val(t.pullups)}" placeholder="repetições">`, 'puxar')}`;
  if (st === 2) return `
    <p class="muted small">O que você não souber fica pendente e vira missão de avaliação.</p>
    ${testBlock('cardio', 'Cardio', `<div class="field-row">${field('cooperM', 'Cooper (m em 12 min)', t.cooperM)}<div><label for="run3k">ou 3 km (mm:ss)</label><input id="run3k" value="${t.run3kSec ? `${Math.floor(t.run3kSec / 60)}:${String(t.run3kSec % 60).padStart(2, '0')}` : ''}" placeholder="18:30"></div></div>`)}
    ${testBlock('plankSec', 'Prancha', `<input id="plankSec" inputmode="numeric" value="${val(t.plankSec)}" placeholder="segundos">`, 'core')}
    ${testBlock('situps1min', 'Abdominais em 1 min', `<input id="situps1min" inputmode="numeric" value="${val(t.situps1min)}" placeholder="repetições">`, 'core')}`;
  if (st === 3) return `
    ${likert('f', FOCUS_QUESTIONS, draft.focus)}
    ${testBlock('focusMin', 'Tempo de foco', `<input id="focusMin" inputmode="numeric" value="${val(draft.focusMin)}" placeholder="minutos focado sem se distrair">`)}`;
  if (st === 4) return `
    ${likert('d', DISCIPLINE_QUESTIONS, draft.disc)}
    ${field('trainDays', 'Quantos dias por semana você treina hoje? (0–7)', draft.trainDays, 'inputmode="numeric"')}`;
  return `
    <p class="muted small">O Sistema gera as missões respeitando o seu tempo.</p>
    ${field('minutesPerDay', 'Minutos livres por dia para as missões', draft.minutesPerDay, 'inputmode="numeric"')}
    <label>Dias de academia</label>
    <div class="chips">${WEEK_ORDER.map(i => { const d = WEEKDAYS[i]; return `<span class="chip gymday ${draft.gymDays.includes(i) ? 'on' : ''}" data-d="${i}">${d}</span>`; }).join('')}</div>`;
}

function readLikert(root, name, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const on = $(`.likert[data-q="${name}-${i}"] .chip.on`, root);
    out.push(on ? Number(on.dataset.v) : undefined);
  }
  return out;
}

function readNever(root) {
  $$('.test-block', root).forEach(b => { draft.never[b.dataset.test] = b.classList.contains('off'); });
}

/** Lê o passo atual para o rascunho e devolve os erros do passo. */
function collect(root) {
  const st = draft.step;
  const v = id => ($(`#${id}`, root) ? num($(`#${id}`, root)) : undefined);
  readNever(root);
  const skip = k => !!draft.never[k];
  if (st === 0) {
    draft.hunterName = $('#hunter', root).value.trim();
    draft.profile = { sex: $('#sex', root).value, age: v('age'), weightKg: v('weightKg'), heightCm: v('heightCm'), waistCm: v('waistCm') };
    const errs = draft.hunterName ? [] : ['Nome de caçador: obrigatório.'];
    return [...errs, ...validateCalibration(draft.profile, {})];
  }
  if (st === 1) {
    draft.lifts = {};
    const errs = [];
    for (const k of Object.keys(LIFT_RATIOS)) {
      if (skip(k)) continue;
      const kg = v(`kg_${k}`), reps = v(`reps_${k}`);
      if (kg === undefined && reps === undefined) continue;
      if (kg === undefined || reps === undefined) { errs.push(`${LIFT_RATIOS[k].label}: informe carga e repetições, ou marque "${NEVER}".`); continue; }
      draft.lifts[k] = { kg, reps };
    }
    draft.tests.pushups = skip('pushups') ? undefined : v('pushups');
    draft.tests.pullups = skip('pullups') ? undefined : v('pullups');
    const lifts = Object.entries(draft.lifts).map(([lift, x]) => ({ lift, ...x }));
    return [...errs, ...validateCalibration(draft.profile, { lifts, pushups: draft.tests.pushups, pullups: draft.tests.pullups })];
  }
  if (st === 2) {
    const cardioOff = skip('cardio');
    Object.assign(draft.tests, {
      cooperM: cardioOff ? undefined : v('cooperM'),
      run3kSec: cardioOff ? undefined : parseTime($('#run3k', root).value),
      plankSec: skip('plankSec') ? undefined : v('plankSec'),
      situps1min: skip('situps1min') ? undefined : v('situps1min'),
    });
    return validateCalibration(draft.profile, draft.tests);
  }
  if (st === 3) {
    draft.focus = readLikert(root, 'f', FOCUS_QUESTIONS.length);
    draft.focusMin = skip('focusMin') ? undefined : v('focusMin');
    const errs = draft.focus.some(a => a === undefined) ? ['Responda todas as perguntas.'] : [];
    return [...errs, ...validateCalibration(draft.profile, { focusMin: draft.focusMin })];
  }
  if (st === 4) {
    draft.disc = readLikert(root, 'd', DISCIPLINE_QUESTIONS.length);
    draft.trainDays = v('trainDays');
    const errs = draft.disc.some(a => a === undefined) ? ['Responda todas as perguntas.'] : [];
    if (draft.trainDays === undefined) errs.push('Dias de treino: obrigatório.');
    return [...errs, ...validateCalibration(draft.profile, { trainDays: draft.trainDays })];
  }
  draft.minutesPerDay = v('minutesPerDay');
  draft.gymDays = $$('.gymday.on', root).map(c => Number(c.dataset.d));
  if (!Number.isFinite(draft.minutesPerDay) || draft.minutesPerDay < 10 || draft.minutesPerDay > 600) return ['Minutos livres: entre 10 e 600.'];
  return [];
}

function finish(ctx) {
  const lifts = Object.entries(draft.lifts).map(([lift, x]) => ({ lift, ...x }));
  const tests = { ...draft.tests, lifts };
  for (const k of Object.keys(tests)) if (tests[k] === undefined) delete tests[k];
  const state = newState({
    hunterName: draft.hunterName,
    profile: draft.profile,
    tests,
    focusAnswers: normalizeAnswers(draft.focus, FOCUS_QUESTIONS),
    focusMin: draft.focusMin,
    discAnswers: normalizeAnswers(draft.disc, DISCIPLINE_QUESTIONS),
    trainDays: draft.trainDays,
    settings: { minutesPerDay: draft.minutesPerDay, gymDays: draft.gymDays },
  }, ctx.today());
  draft = null;
  ctx.set(state, 'Você despertou. Bem-vindo ao Sistema.');
  ctx.go('status');
}

export function resetCalibrationDraft() { draft = null; }
