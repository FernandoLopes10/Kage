// Categorias de teste por dimensão. Uma dimensão só fica "avaliada" com pelo menos 1 teste em cada categoria.
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const lift = (m, k) => !!(m.bestLifts && m.bestLifts[k] > 0);

/** fields: o que o formulário de avaliação pede (lift = carga + reps; num = número; time = mm:ss). */
export const CATEGORIES = [
  { dim: 'forca', cat: 'empurrar', label: 'empurrar', hint: 'flexões até a falha ou supino',
    has: m => isNum(m.pushups) || lift(m, 'supino') || lift(m, 'supino_halteres'),
    fields: [{ key: 'pushups', type: 'num', label: 'Flexões até a falha' }, { key: 'supino', type: 'lift', label: 'Supino reto (barra)' }] },
  { dim: 'forca', cat: 'puxar', label: 'puxar', hint: 'barras fixas até a falha ou remada',
    has: m => isNum(m.pullups) || lift(m, 'remada'),
    fields: [{ key: 'pullups', type: 'num', label: 'Barras fixas até a falha' }, { key: 'remada', type: 'lift', label: 'Remada curvada (barra)' }] },
  { dim: 'forca', cat: 'pernas', label: 'pernas', hint: 'agachamento ou levantamento terra',
    has: m => lift(m, 'agachamento') || lift(m, 'terra'),
    fields: [{ key: 'agachamento', type: 'lift', label: 'Agachamento livre' }, { key: 'terra', type: 'lift', label: 'Levantamento terra' }] },
  { dim: 'resistencia', cat: 'cardio', label: 'cardio', hint: 'Cooper (12 min) ou 3 km',
    has: m => isNum(m.cooperM),
    fields: [{ key: 'cooperM', type: 'num', label: 'Cooper (metros em 12 min)' }, { key: 'run3kSec', type: 'time', label: '3 km (mm:ss)' }] },
  { dim: 'resistencia', cat: 'core', label: 'core', hint: 'prancha ou abdominais em 1 min',
    has: m => isNum(m.plankSec) || isNum(m.situps1min),
    fields: [{ key: 'plankSec', type: 'num', label: 'Prancha (segundos)' }, { key: 'situps1min', type: 'num', label: 'Abdominais em 1 min' }] },
  { dim: 'foco', cat: 'tempo', label: 'tempo de foco', hint: 'maior tempo focado sem distração',
    has: m => isNum(m.focusMin),
    fields: [{ key: 'focusMin', type: 'num', label: 'Minutos de foco sem distração' }] },
];

export function missingCategories(state) {
  const m = state.maxes || {};
  return CATEGORIES.filter(c => !c.has(m)).map(({ dim, cat, label, hint, fields }) => ({ dim, cat, label, hint, fields }));
}

export function categoryOf(cat) {
  return CATEGORIES.find(c => c.cat === cat);
}

/** 'avaliada' | 'provisoria' | 'nao_avaliada' */
export function dimensionStatus(state, dim) {
  if (state.scores[dim] === null || state.scores[dim] === undefined) return 'nao_avaliada';
  const m = state.maxes || {};
  return CATEGORIES.some(c => c.dim === dim && !c.has(m)) ? 'provisoria' : 'avaliada';
}
