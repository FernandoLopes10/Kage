// Catálogo de modelos de missão. Cada modelo calcula alvo e minutos a partir do estado.
// `load` = carga acumulada do modelo × dificuldade global. Ajuste os números aqui.
const r = Math.round;

export const XP_BASE = { forca: 25, resistencia: 20, foco: 20, disciplina: 15, equilibrio: 15, extra: 10, penalidade: 40, mensal: 40, avaliacao: 30 }

// Máximo de missões de avaliação (testes pendentes) por dia.
export const MAX_EVAL_PER_DAY = 2;;

export const TEMPLATES = {
  treino_forca: {
    dim: 'forca',
    build: (s, load) => {
      const sets = Math.max(6, r((8 + (s.stages.forca || 1) / 2) * load));
      return { title: `Treino de força: registre ${sets} séries`, target: sets, unit: 'séries', minutes: sets * 3 };
    },
    shrink: m => { const sets = Math.max(4, Math.floor(m.minutesCap / 3)); return { ...m, target: sets, minutes: sets * 3, title: `Treino de força: registre ${sets} séries` }; },
  },
  flexoes: {
    dim: 'forca',
    build: (s, load) => {
      const max = (s.maxes && s.maxes.pushups) || 10;
      const reps = Math.max(3, r(max * 0.7 * load));
      return { title: `Flexões: 3 séries de ${reps}`, target: reps, sets: 3, unit: 'repetições', minutes: 10 };
    },
    shrink: m => ({ ...m, minutes: 10 }),
  },
  cardio: {
    dim: 'resistencia',
    build: (s, load) => {
      const min = Math.min(60, r((15 + 2 * (s.stages.resistencia || 1)) * load));
      return { title: `Cardio: ${min} min contínuos`, target: min, unit: 'min', minutes: min };
    },
    shrink: m => { const min = Math.max(10, m.minutesCap); return { ...m, target: min, minutes: min, title: `Cardio: ${min} min contínuos` }; },
  },
  foco: {
    dim: 'foco',
    build: (s, load) => {
      const st = s.stages.foco || 1;
      const len = Math.min(50, r((15 + 5 * Math.floor(st / 3)) * load));
      const n = st >= 10 ? 3 : 2;
      return { title: `Foco: ${n} sessões de ${len} min`, target: n, sessionMin: len, unit: 'sessões', minutes: n * len };
    },
    shrink: m => {
      const n = Math.max(1, Math.min(m.target, Math.floor(m.minutesCap / m.sessionMin)));
      const len = n === 1 ? Math.max(10, Math.min(m.sessionMin, m.minutesCap)) : m.sessionMin;
      return { ...m, target: n, sessionMin: len, minutes: n * len, title: `Foco: ${n} ${n === 1 ? 'sessão' : 'sessões'} de ${len} min` };
    },
  },
  tarefas: {
    dim: 'disciplina',
    build: (s, load) => {
      const n = Math.max(1, r((2 + Math.floor((s.stages.disciplina || 1) / 5)) * load));
      return { title: `Concluir ${n} ${n === 1 ? 'tarefa' : 'tarefas'} do dia`, target: n, unit: 'tarefas', minutes: 0 };
    },
  },
};

// Missão de equilíbrio por dimensão (carga reduzida, 60%).
export const BALANCE_TEMPLATE = { forca: 'flexoes', resistencia: 'cardio', foco: 'foco', disciplina: 'tarefas' };
export const BALANCE_LOAD = 0.6;
