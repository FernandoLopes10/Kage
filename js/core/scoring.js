import {
  LIFT_RATIOS, PULLUP_LEVELS, PUSHUP_NORMS, COOPER_NORMS, PLANK_ANCHORS, SITUP_BASE, SITUP_DECADE_DROP,
  FOCUS_TIME_ANCHORS, TRAIN_DAYS_ANCHORS, FOCUS_QUESTIONS, DISCIPLINE_QUESTIONS, LIMITS,
} from '../data/norms.js';

const isNum = v => typeof v === 'number' && Number.isFinite(v);

/** 1RM estimado pela fórmula de Epley: kg × (1 + reps/30). Com 1 repetição, retorna a própria carga. */
export function epley1RM(kg, reps) {
  if (!isNum(kg) || kg <= 0 || !isNum(reps) || reps <= 0) return 0;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

/** Interpolação linear em âncoras [[x, nota]] ordenadas por x; satura nas pontas. Retorna inteiro. */
export function interp(value, anchors) {
  if (!isNum(value)) return 0;
  if (value <= anchors[0][0]) return Math.round(anchors[0][1]);
  for (let i = 1; i < anchors.length; i++) {
    const [x0, y0] = anchors[i - 1];
    const [x1, y1] = anchors[i];
    if (value <= x1) return Math.round(x1 === x0 ? y1 : y0 + ((value - x0) / (x1 - x0)) * (y1 - y0));
  }
  return Math.round(anchors[anchors.length - 1][1]);
}

// Níveis [beginner, novice, intermediate, advanced, elite] → âncoras de nota.
function levelAnchors(lv) {
  const pts = [[lv[0], 15], [lv[1], 30], [lv[2], 50], [lv[3], 70], [lv[4], 88], [lv[4] * 1.15, 100]];
  return lv[0] > 0 ? [[0, 0], ...pts] : pts;
}

// Categorias [below, average, above, good, excellent] → âncoras de nota.
function categoryAnchors(c) {
  return [[0, 0], [c[0] * 0.5, 5], [c[0], 20], [c[1], 40], [c[2], 55], [c[3], 70], [c[4], 85], [c[4] * 1.25, 100]];
}

function byAge(table, age) {
  return (table.find(([maxAge]) => age <= maxAge) || table[table.length - 1])[1];
}

const mean = arr => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
const sexOf = p => (p.sex === 'F' ? 'F' : 'M');

/** Força: levantamentos (relativos ao peso), flexões e barras. Usa só os testes informados. */
export function strengthScore(profile, tests = {}) {
  const sex = sexOf(profile);
  const parts = {};
  for (const l of tests.lifts || []) {
    const norm = LIFT_RATIOS[l.lift];
    if (!norm || !isNum(profile.weightKg) || profile.weightKg <= 0) continue;
    const ratio = epley1RM(l.kg, l.reps) / profile.weightKg;
    parts[l.lift] = interp(ratio, levelAnchors(norm[sex]));
  }
  if (isNum(tests.pushups)) {
    const c = byAge(PUSHUP_NORMS[sex], profile.age);
    parts.flexoes = interp(tests.pushups, categoryAnchors(c));
  }
  if (isNum(tests.pullups)) parts.barras = interp(tests.pullups, levelAnchors(PULLUP_LEVELS[sex]));
  return { score: mean(Object.values(parts)), parts };
}

/** Distância equivalente de 12 min a partir do tempo de 3 km (mesmo ritmo). */
export function cooperFrom3k(seconds) {
  return isNum(seconds) && seconds > 0 ? (3000 * 720) / seconds : NaN;
}

/** Resistência: Cooper (ou 3 km), prancha e abdominais em 1 min. */
export function enduranceScore(profile, tests = {}) {
  const sex = sexOf(profile);
  const parts = {};
  const d12 = isNum(tests.cooperM) ? tests.cooperM : cooperFrom3k(tests.run3kSec);
  if (isNum(d12)) {
    const [below, avg, above, exc] = byAge(COOPER_NORMS[sex], profile.age);
    parts.cardio = interp(d12, categoryAnchors([below, avg, above, (above + exc) / 2, exc]));
  }
  if (isNum(tests.plankSec)) parts.prancha = interp(tests.plankSec, PLANK_ANCHORS);
  if (isNum(tests.situps1min)) {
    const decades = Math.max(0, Math.floor((profile.age - 20) / 10));
    const c = SITUP_BASE[sex].map(v => Math.max(1, v - decades * SITUP_DECADE_DROP));
    parts.abdominais = interp(tests.situps1min, categoryAnchors(c));
  }
  return { score: mean(Object.values(parts)), parts };
}

/** Converte respostas Likert 1–5 (com itens invertidos) em 0–100. */
export function questionnaireScore(answers, questions) {
  const valid = (answers || []).map((a, i) => [a, questions[i]]).filter(([a, q]) => q && isNum(a) && a >= 1 && a <= 5);
  if (!valid.length) return NaN;
  const total = valid.reduce((s, [a, q]) => s + (q.reverse ? 6 - a : a) - 1, 0);
  return Math.round((total / (valid.length * 4)) * 100);
}

export function focusScore(answers, focusMinutes) {
  const parts = {};
  const q = questionnaireScore(answers, FOCUS_QUESTIONS.map(() => ({ reverse: false })));
  if (isNum(q)) parts.questionario = q;
  if (isNum(focusMinutes)) parts.tempo = interp(focusMinutes, FOCUS_TIME_ANCHORS);
  return { score: mean(Object.values(parts)), parts };
}

export function disciplineInitialScore(answers, trainDaysPerWeek) {
  const parts = {};
  const q = questionnaireScore(answers, DISCIPLINE_QUESTIONS.map(() => ({ reverse: false })));
  if (isNum(q)) parts.questionario = q;
  if (isNum(trainDaysPerWeek)) parts.frequencia = interp(trainDaysPerWeek, TRAIN_DAYS_ANCHORS);
  return { score: mean(Object.values(parts)), parts };
}

/** Converte as respostas brutas da tela (itens invertidos) para a escala "maior = melhor". */
export function normalizeAnswers(raw, questions) {
  return (raw || []).map((a, i) => (questions[i] && questions[i].reverse && isNum(a) ? 6 - a : a));
}

export function bodyMetrics(p) {
  const h = p.heightCm / 100;
  const imc = Math.round((p.weightKg / (h * h)) * 10) / 10;
  const imcLabel = imc < 18.5 ? 'Abaixo do peso' : imc < 25 ? 'Normal' : imc < 30 ? 'Sobrepeso' : 'Obesidade';
  const rce = isNum(p.waistCm) ? Math.round((p.waistCm / p.heightCm) * 100) / 100 : null;
  const rceLabel = rce === null ? '' : rce < 0.5 ? 'Saudável' : rce < 0.6 ? 'Atenção' : 'Risco aumentado';
  return { imc, imcLabel, rce, rceLabel };
}

const LABELS = {
  age: 'Idade', weightKg: 'Peso', heightCm: 'Altura', waistCm: 'Cintura', pushups: 'Flexões', pullups: 'Barras',
  situps1min: 'Abdominais', cooperM: 'Cooper', run3kSec: 'Tempo de 3 km', plankSec: 'Prancha', focusMin: 'Tempo de foco', trainDays: 'Dias de treino',
};

function checkRange(errors, key, value, required) {
  if (value === undefined || value === null || value === '') {
    if (required) errors.push(`${LABELS[key] || key}: obrigatório.`);
    return;
  }
  const [lo, hi] = LIMITS[key];
  if (!isNum(value) || value < lo || value > hi) errors.push(`${LABELS[key] || key}: informe um valor entre ${lo} e ${hi}.`);
}

/** Lista de erros legíveis; vazia = válido. */
export function validateCalibration(profile, tests = {}) {
  const errors = [];
  if (profile.sex !== 'M' && profile.sex !== 'F') errors.push('Sexo: escolha masculino ou feminino.');
  for (const k of ['age', 'weightKg', 'heightCm']) checkRange(errors, k, profile[k], true);
  checkRange(errors, 'waistCm', profile.waistCm, false);
  for (const k of ['pushups', 'pullups', 'situps1min', 'cooperM', 'run3kSec', 'plankSec', 'focusMin', 'trainDays']) checkRange(errors, k, tests[k], false);
  for (const l of tests.lifts || []) {
    if (!LIFT_RATIOS[l.lift]) { errors.push('Exercício de força desconhecido.'); continue; }
    const name = LIFT_RATIOS[l.lift].label;
    if (!isNum(l.kg) || l.kg < LIMITS.kg[0] || l.kg > LIMITS.kg[1]) errors.push(`${name}: carga entre ${LIMITS.kg[0]} e ${LIMITS.kg[1]} kg.`);
    if (!isNum(l.reps) || l.reps < LIMITS.reps[0] || l.reps > LIMITS.reps[1]) errors.push(`${name}: repetições entre 1 e 30.`);
  }
  return errors;
}
