import { esc, num, parseTime, $, $$, WEEKDAYS } from './dom.js';
import { LIFT_RATIOS, FOCUS_QUESTIONS, DISCIPLINE_QUESTIONS } from '../data/norms.js';
import { validateCalibration, normalizeAnswers } from '../core/scoring.js';
import { newState } from '../core/state.js';

const STEPS = ['Perfil', 'Força', 'Resistência', 'Foco', 'Disciplina', 'Rotina'];
const LIKERT = ['Discordo totalmente', 'Discordo', 'Neutro', 'Concordo', 'Concordo totalmente'];

// Rascunho em memória enquanto a calibração está aberta.
let draft = null;
const freshDraft = () => ({ step: 0, profile: {}, tests: {}, lifts: {}, focus: [], disc: [], focusMin: undefined, trainDays: undefined, minutesPerDay: 60, gymDays: [1, 3, 5] });

export function renderCalibration(ctx, root) {
  if (!draft) draft = freshDraft();
  const st = draft.step;
  root.innerHTML = `
    <div class="window violet">
      <div class="window-title">Despertar <span class="muted">${st + 1}/${STEPS.length}</span></div>
      <div class="steps">${STEPS.map((_, i) => `<span class="${i <= st ? 'on' : ''}"></span>`).join('')}</div>
      <h2>${STEPS[st]}</h2>
      <div id="stepBody">${stepBody(st)}</div>
      <div class="errors" id="errs"></div>
      <div class="row between" style="margin-top:12px">
        <button id="back" ${st === 0 ? 'disabled' : ''}>Voltar</button>
        <button class="primary" id="next">${st === STEPS.length - 1 ? 'Despertar' : 'Avançar'}</button>
      </div>
    </div>`;

  $$('.likert', root).forEach(el => {
    el.addEventListener('click', ev => {
      const c = ev.target.closest('.chip'); if (!c) return;
      $$('.chip', el).forEach(x => x.classList.remove('on')); c.classList.add('on');
    });
  });
  $$('.gymday', root).forEach(c => c.addEventListener('click', () => c.classList.toggle('on')));

  $('#back', root).onclick = () => { collect(root); draft.step--; renderCalibration(ctx, root); };
  $('#next', root).onclick = () => {
    const errs = collect(root);
    if (errs.length) { $('#errs', root).innerHTML = errs.map(esc).join('<br>'); return; }
    if (draft.step < STEPS.length - 1) { draft.step++; renderCalibration(ctx, root); window.scrollTo(0, 0); return; }
    finish(ctx);
  };
}

function field(id, label, value, attrs = '') {
  return `<div><label for="${id}">${label}</label><input id="${id}" inputmode="decimal" value="${value ?? ''}" ${attrs}></div>`;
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
    <label>Sexo</label>
    <select id="sex"><option value="">Escolha</option><option value="M" ${p.sex === 'M' ? 'selected' : ''}>Masculino</option><option value="F" ${p.sex === 'F' ? 'selected' : ''}>Feminino</option></select>
    <div class="field-row">${field('age', 'Idade', p.age)}${field('weightKg', 'Peso (kg)', p.weightKg)}</div>
    <div class="field-row">${field('heightCm', 'Altura (cm)', p.heightCm)}${field('waistCm', 'Cintura (cm, opcional)', p.waistCm)}</div>`;
  if (st === 1) return `
    <p class="muted small">Informe a carga e as repetições de uma série boa e recente (até 30 reps). Preencha só o que você faz; o resto pode ficar em branco.</p>
    ${Object.entries(LIFT_RATIOS).map(([k, v]) => `
      <div class="q"><b>${esc(v.label)}</b> <span class="small muted">(${v.pattern})</span>
      <div class="field-row">${field(`kg_${k}`, 'Carga (kg)', draft.lifts[k]?.kg)}${field(`reps_${k}`, 'Repetições', draft.lifts[k]?.reps)}</div></div>`).join('')}
    <div class="field-row">${field('pushups', 'Flexões até a falha', t.pushups)}${field('pullups', 'Barras fixas até a falha', t.pullups)}</div>`;
  if (st === 2) return `
    <p class="muted small">Cardio: use o teste de Cooper (distância em 12 min) <b>ou</b> o tempo em 3 km.</p>
    <div class="field-row">${field('cooperM', 'Cooper (metros)', t.cooperM)}<div><label for="run3k">3 km (mm:ss)</label><input id="run3k" value="${t.run3kSec ? `${Math.floor(t.run3kSec / 60)}:${String(t.run3kSec % 60).padStart(2, '0')}` : ''}" placeholder="18:30"></div></div>
    <div class="field-row">${field('plankSec', 'Prancha (segundos)', t.plankSec)}${field('situps1min', 'Abdominais em 1 min', t.situps1min)}</div>`;
  if (st === 3) return `
    ${likert('f', FOCUS_QUESTIONS, draft.focus)}
    ${field('focusMin', 'Quanto tempo (min) você consegue focar sem se distrair?', draft.focusMin)}`;
  if (st === 4) return `
    ${likert('d', DISCIPLINE_QUESTIONS, draft.disc)}
    ${field('trainDays', 'Quantos dias por semana você treina hoje? (0–7)', draft.trainDays)}`;
  return `
    <p class="muted small">O Sistema gera as missões respeitando o seu tempo.</p>
    ${field('minutesPerDay', 'Minutos livres por dia para as missões', draft.minutesPerDay)}
    <label>Dias de academia</label>
    <div class="chips">${WEEKDAYS.map((d, i) => `<span class="chip gymday ${draft.gymDays.includes(i) ? 'on' : ''}" data-d="${i}">${d}</span>`).join('')}</div>`;
}

function readLikert(root, name, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const on = $(`.likert[data-q="${name}-${i}"] .chip.on`, root);
    out.push(on ? Number(on.dataset.v) : undefined);
  }
  return out;
}

/** Lê o passo atual para o rascunho e devolve os erros do passo. */
function collect(root) {
  const st = draft.step;
  const v = id => num($(`#${id}`, root));
  if (st === 0) {
    draft.profile = { sex: $('#sex', root).value, age: v('age'), weightKg: v('weightKg'), heightCm: v('heightCm'), waistCm: v('waistCm') };
    return validateCalibration(draft.profile, {});
  }
  if (st === 1) {
    draft.lifts = {};
    const errs = [];
    for (const k of Object.keys(LIFT_RATIOS)) {
      const kg = v(`kg_${k}`), reps = v(`reps_${k}`);
      if (kg === undefined && reps === undefined) continue;
      if (kg === undefined || reps === undefined) { errs.push(`${LIFT_RATIOS[k].label}: informe carga e repetições.`); continue; }
      draft.lifts[k] = { kg, reps };
    }
    draft.tests.pushups = v('pushups');
    draft.tests.pullups = v('pullups');
    const lifts = Object.entries(draft.lifts).map(([lift, x]) => ({ lift, ...x }));
    return [...errs, ...validateCalibration(draft.profile, { lifts, pushups: draft.tests.pushups, pullups: draft.tests.pullups })];
  }
  if (st === 2) {
    Object.assign(draft.tests, { cooperM: v('cooperM'), run3kSec: parseTime($('#run3k', root).value), plankSec: v('plankSec'), situps1min: v('situps1min') });
    return validateCalibration(draft.profile, draft.tests);
  }
  if (st === 3) {
    draft.focus = readLikert(root, 'f', FOCUS_QUESTIONS.length);
    draft.focusMin = v('focusMin');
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
