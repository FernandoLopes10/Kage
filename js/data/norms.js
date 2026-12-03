// Tabelas de referência do Kage. Cada bloco cita a fonte. Valores editáveis.

// Força: múltiplos do peso corporal (1RM ÷ peso) nos níveis Beginner, Novice, Intermediate, Advanced, Elite.
// Fonte: StrengthLevel.com (strength standards por peso corporal), linhas de homem 80 kg e mulher 60 kg.
// Percentis entre levantadores: Beginner 5%, Novice 20%, Intermediate 50%, Advanced 80%, Elite 95%.
// Observação: a razão varia com o peso corporal (pessoas mais leves tendem a razões maiores).
export const LIFT_RATIOS = {
  supino:          { label: 'Supino reto (barra)',        pattern: 'empurrar', M: [0.70, 0.94, 1.23, 1.55, 1.89], F: [0.32, 0.52, 0.78, 1.10, 1.47] },
  supino_halteres: { label: 'Supino com halteres (por halter)', pattern: 'empurrar', M: [0.24, 0.35, 0.50, 0.66, 0.85], F: [0.12, 0.20, 0.32, 0.47, 0.63] },
  agachamento:     { label: 'Agachamento livre',          pattern: 'pernas',   M: [0.94, 1.26, 1.65, 2.10, 2.58], F: [0.53, 0.82, 1.20, 1.65, 2.15] },
  terra:           { label: 'Levantamento terra',         pattern: 'pernas',   M: [1.11, 1.49, 1.94, 2.45, 2.99], F: [0.67, 1.00, 1.43, 1.93, 2.48] },
  remada:          { label: 'Remada curvada (barra)',     pattern: 'puxar',    M: [0.60, 0.83, 1.10, 1.43, 1.76], F: [0.29, 0.44, 0.63, 0.85, 1.09] },
};

// Barras fixas (repetições). Fonte: StrengthLevel.com, padrões gerais.
export const PULLUP_LEVELS = { M: [1, 7, 13, 21, 30], F: [0, 1, 6, 12, 19] };

// Flexões até a falha, por faixa etária: [Below Average, Average, Above Average, Good, Excellent] (mínimos).
// Fonte: normas baseadas no ACSM (Topend Sports, Push-Up Test).
export const PUSHUP_NORMS = {
  M: [[19, [25, 31, 35, 47, 56]], [29, [20, 24, 30, 39, 47]], [39, [15, 20, 25, 34, 41]], [49, [12, 16, 21, 28, 34]], [59, [9, 13, 18, 25, 31]], [200, [6, 11, 17, 24, 30]]],
  F: [[19, [12, 18, 21, 27, 35]], [29, [12, 17, 23, 30, 36]], [39, [10, 14, 22, 30, 37]], [49, [8, 11, 17, 24, 31]], [59, [7, 10, 14, 21, 25]], [200, [3, 5, 12, 19, 23]]],
};

// Cooper 12 min (metros), por faixa etária: [Below Avg, Average, Above Avg, Excellent] (mínimos).
// Fonte: Cooper (1968), tabela em metros da Topend Sports. Menores de 20 usam a faixa 20–29.
export const COOPER_NORMS = {
  M: [[29, [1600, 2200, 2400, 2800]], [39, [1500, 1900, 2300, 2700]], [49, [1400, 1700, 2100, 2500]], [200, [1300, 1600, 2000, 2400]]],
  F: [[29, [1500, 1800, 2200, 2700]], [39, [1400, 1700, 2000, 2500]], [49, [1200, 1500, 1900, 2300]], [200, [1100, 1400, 1700, 2200]]],
};

// Prancha (segundos) → nota. Fonte: categorias da Topend Sports (Plank Test) e médias de
// Strand et al. (2014), J. Human Kinetics 40:93–102 (homens 124 s, mulheres 83 s).
export const PLANK_ANCHORS = [[0, 0], [15, 10], [30, 25], [60, 40], [120, 55], [240, 75], [360, 88], [450, 100]];

// Abdominais em 1 min — APROXIMADO (USPIS Applicant Physical Assessment; tabelas BYU).
// [Below Avg, Average, Above Avg, Good, Excellent] para homens de 20–29; mulheres −6; −4 por década após os 29.
export const SITUP_BASE = { M: [27, 35, 40, 45, 50], F: [21, 29, 34, 39, 44] };
export const SITUP_DECADE_DROP = 4;

// Foco: tempo máximo de concentração sem distração (minutos) → nota.
export const FOCUS_TIME_ANCHORS = [[0, 0], [5, 10], [15, 30], [25, 50], [45, 70], [60, 80], [90, 90], [120, 100]];

// Disciplina inicial: dias de treino por semana → nota.
export const TRAIN_DAYS_ANCHORS = [[0, 0], [1, 20], [2, 40], [3, 60], [4, 75], [5, 85], [6, 95], [7, 100]];

// Questionários (autoria própria, inspirados nos construtos da Escala Breve de Autocontrole — Tangney et al., 2004).
// Respostas de 1 (discordo totalmente) a 5 (concordo totalmente). Itens com reverse=true são invertidos.
export const FOCUS_QUESTIONS = [
  { q: 'Consigo me organizar e planejar o meu dia.', reverse: false },
  { q: 'Costumo cumprir o que planejo.', reverse: false },
  { q: 'Me distraio com o celular quando deveria estar fazendo outra coisa.', reverse: true },
  { q: 'Consigo resistir a tentações quando tenho uma tarefa importante.', reverse: false },
  { q: 'Deixo coisas importantes para a última hora.', reverse: true },
  { q: 'Consigo manter a concentração em uma tarefa por bastante tempo.', reverse: false },
  { q: 'Começo várias coisas e não termino.', reverse: true },
  { q: 'Penso nas consequências antes de agir.', reverse: false },
  { q: 'Tenho dificuldade em dizer não a distrações e convites.', reverse: true },
  { q: 'Quando decido algo, sigo até o fim mesmo sem vontade.', reverse: false },
];

export const DISCIPLINE_QUESTIONS = [
  { q: 'Tenho horários fixos para dormir e acordar.', reverse: false },
  { q: 'Mantenho uma rotina de treino há pelo menos um mês.', reverse: false },
  { q: 'Faço o que é preciso mesmo quando estou desmotivado.', reverse: false },
  { q: 'Abandono hábitos novos nas primeiras semanas.', reverse: true },
  { q: 'Cumpro prazos e compromissos que assumo.', reverse: false },
];

// Limites de validação das entradas.
export const LIMITS = {
  age: [12, 100], weightKg: [30, 300], heightCm: [120, 230], waistCm: [40, 200],
  kg: [0.5, 500], reps: [1, 30], pushups: [0, 200], pullups: [0, 100], situps1min: [0, 120],
  cooperM: [500, 5500], run3kSec: [480, 3600], plankSec: [0, 3600], focusMin: [0, 600], trainDays: [0, 7],
};
