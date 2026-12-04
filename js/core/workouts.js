import { logTraining, addDays, weekStart, audit } from './state.js';
import { weekdayOf } from './missions.js';

export const MAX_BACKDATE_DAYS = 6;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
let seq = 0;
const uid = p => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

function cleanExercises(list) {
  return (list || [])
    .filter(e => e && e.exId && e.name)
    .map(e => ({
      exId: String(e.exId), name: String(e.name).slice(0, 80),
      sets: Math.min(20, Math.max(1, Math.trunc(e.sets) || 3)),
      reps: Math.min(100, Math.max(1, Math.trunc(e.reps) || 10)),
    }));
}

function validateFicha(data) {
  const name = String(data.name || '').trim();
  if (!name) return { error: 'Dê um nome para a ficha.' };
  const exercises = cleanExercises(data.exercises);
  if (!exercises.length) return { error: 'Adicione ao menos um exercício.' };
  const weekdays = [...new Set((data.weekdays || []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return { ficha: { name: name.slice(0, 40), weekdays, exercises } };
}

export function createFicha(state, data) {
  const v = validateFicha(data);
  if (v.error) return { state, error: v.error };
  const f = { id: uid('f'), ...v.ficha };
  return { state: { ...state, fichas: [...(state.fichas || []), f] }, id: f.id };
}

export function updateFicha(state, id, data) {
  const v = validateFicha(data);
  if (v.error) return { state, error: v.error };
  return { state: { ...state, fichas: state.fichas.map(f => (f.id === id ? { ...f, ...v.ficha } : f)) } };
}

export function deleteFicha(state, id) {
  return { ...state, fichas: state.fichas.filter(f => f.id !== id) };
}

/** Ficha marcada como sugerida para o dia da semana da data (ou null). */
export function suggestedFicha(state, date) {
  const wd = weekdayOf(date);
  return (state.fichas || []).find(f => f.weekdays.includes(wd)) || null;
}

/** Séries da última vez que o exercício foi feito nesta ficha; se nunca, do último registro qualquer. */
export function lastSets(state, exId, fichaId) {
  const ws = [...(state.workouts || [])].sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
  if (fichaId) {
    for (const w of ws) {
      if (w.fichaId !== fichaId) continue;
      const e = w.entries.find(x => x.exId === exId && x.sets && x.sets.length);
      if (e) return e.sets.map(({ kg, reps }) => ({ kg, reps }));
    }
  }
  for (let i = state.trainingLog.length - 1; i >= 0; i--) {
    const l = state.trainingLog[i];
    if (l.exerciseId === exId && l.sets && l.sets.length) return l.sets.map(({ kg, reps }) => ({ kg, reps }));
  }
  return null;
}

function cleanEntry(e) {
  const sets = (e.sets || []).filter(x => isNum(x.kg) && x.kg >= 0 && x.kg <= 500 && Number.isInteger(x.reps) && x.reps >= 1 && x.reps <= 200);
  const cardio = e.cardio && isNum(e.cardio.min) && e.cardio.min > 0 && e.cardio.min <= 600
    ? { min: e.cardio.min, km: isNum(e.cardio.km) && e.cardio.km > 0 && e.cardio.km <= 100 ? e.cardio.km : 0 } : null;
  if (!sets.length && !cardio) return null;
  return { exId: String(e.exId), name: String(e.name || e.exId).slice(0, 80), sets, cardio };
}

/** Salva um treino (dia + horário + ficha ou livre) e registra cada exercício. */
export function saveWorkout(state, data, today) {
  const { date, time, fichaId } = data;
  if (!date || date > today) return { state, error: 'Não dá para registrar treino no futuro.' };
  if (date < addDays(today, -MAX_BACKDATE_DAYS)) return { state, error: `Só é possível registrar até ${MAX_BACKDATE_DAYS} dias para trás.` };
  if (!TIME_RE.test(time || '')) return { state, error: 'Informe o horário (hh:mm).' };
  const entries = (data.entries || []).map(cleanEntry).filter(Boolean);
  if (!entries.length) return { state, error: 'Registre ao menos uma série ou um cardio.' };
  const ficha = fichaId ? (state.fichas || []).find(f => f.id === fichaId) : null;
  const w = { id: uid('w'), date, time, fichaId: ficha ? ficha.id : null, fichaName: ficha ? ficha.name : 'Treino livre', entries };
  let s = { ...state, workouts: [...(state.workouts || []), w] };
  for (const e of entries) {
    s = logTraining(s, { date, exerciseId: e.exId, name: e.name, sets: e.sets, cardio: e.cardio || undefined, workoutId: w.id });
  }
  return { state: audit(s, date, 'treino', { ficha: w.fichaName, exercicios: entries.length }, 'Treino registrado', { horario: time }) };
}

/** Remove o treino e seus registros. As notas não caem (só sobem por registro). */
export function deleteWorkout(state, id) {
  return {
    ...state,
    workouts: state.workouts.filter(w => w.id !== id),
    trainingLog: state.trainingLog.filter(l => l.workoutId !== id),
  };
}

/** Os 7 dias (segunda a domingo) da semana da data, com os treinos de cada dia. */
export function weekSummary(state, date) {
  const ws = weekStart(date);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i);
    return { date: d, workouts: (state.workouts || []).filter(w => w.date === d).sort((a, b) => (a.time < b.time ? -1 : 1)) };
  });
}
