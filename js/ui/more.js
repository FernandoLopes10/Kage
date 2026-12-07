import { WEEK_ORDER, esc, num, parseTime, toast, brDate, $, $$, WEEKDAYS } from './dom.js';
import { declareRest, cancelRest, applyRetestResult, validateImport, addDays } from '../core/state.js';
import { validateCalibration } from '../core/scoring.js';
import { DIM_LABELS, DIMENSIONS } from '../core/rank.js';
import { LIFT_RATIOS } from '../data/norms.js';
import { stageInfo } from '../core/scale.js';

const AUDIT_LABEL = {
  calibracao: 'Calibração', xp: 'XP', nota: 'Nota', reteste: 'Reteste', reincidencia: 'Reincidência', redencao: 'Redenção',
  rebaixamento: 'Rebaixamento', dificuldade: 'Dificuldade', descanso: 'Descanso', meta: 'Meta', semana: 'Semana', treino: 'Treino',
};

export function renderMore(ctx, root) {
  const s = ctx.state;
  const today = ctx.today();
  const rests = Object.entries(s.settings.restDays).filter(([d]) => d >= today).sort();
  const auditList = s.audit.slice(-40).reverse();

  root.innerHTML = `
    <div class="page-head"><h1 class="page-title">Mais</h1><div class="page-sub">Descanso, avaliações, rotina e backup</div></div>
    <div class="window">
      <div class="window-title">Declarar descanso</div>
      <p class="small muted">Descanso planejado: com antecedência, até 2 por semana. Imprevisto (doença, viagem): pode ser hoje. Dias declarados não contam como falha.</p>
      <div class="field-row"><div><label>Data</label><input type="date" id="rDate" value="${addDays(today, 1)}" min="${today}"></div>
      <div><label>Tipo</label><select id="rType"><option value="descanso">Descanso planejado</option><option value="imprevisto">Imprevisto</option></select></div></div>
      <button class="primary block" id="rAdd" style="margin-top:8px">Declarar</button>
      ${rests.map(([d, t]) => `<div class="list-item row between"><span>${brDate(d)} · ${t === 'imprevisto' ? 'Imprevisto' : 'Descanso'}</span>${d > today ? `<button class="small danger" data-rc="${d}">Cancelar</button>` : ''}</div>`).join('')}
    </div>

    <div class="window">
      <div class="window-title">Avaliação e reteste</div>
      <p class="small muted">Registre as provas de uma dimensão. Dimensão provisória ou não avaliada: a nota é recalculada livremente. Já avaliada: sobe livre e cai no máximo 1 estágio. Também tira o selo.</p>
      <label>Dimensão</label>
      <select id="rtDim">${DIMENSIONS.map(d => `<option value="${d}">${DIM_LABELS[d]} — ${s.stages[d] ? stageInfo(s.stages[d]).name : 'não avaliada'}${s.status && s.status[d] === 'provisoria' ? ' (provisória)' : ''}${s.sealed[d] && s.stages[d] ? ' (selada)' : ''}</option>`).join('')}</select>
      <div id="rtBody"></div>
      <div class="errors" id="rtErr"></div>
      <button class="primary block" id="rtGo">Registrar reteste</button>
    </div>

    <div class="window">
      <div class="window-title">Rotina</div>
      <label>Nome de caçador</label><input id="sName" maxlength="24" value="${esc(s.hunterName || '')}">
      <label>Minutos livres por dia</label><input id="sMin" inputmode="numeric" value="${s.settings.minutesPerDay}">
      <label>Dias de academia</label>
      <div class="chips">${WEEK_ORDER.map(i => { const d = WEEKDAYS[i]; return `<span class="chip gd ${s.settings.gymDays.includes(i) ? 'on' : ''}" data-d="${i}">${d}</span>`; }).join('')}</div>
      <p class="small muted" style="margin-top:6px">Vale a partir das missões de amanhã.</p>
      <button class="block" id="sSave" style="margin-top:8px">Salvar rotina</button>
    </div>

    <div class="window">
      <div class="window-title">Backup</div>
      <p class="small muted">Os dados ficam só neste celular. Exporte com frequência; o arquivo também leva o progresso para outro aparelho.</p>
      <div class="row"><button class="grow" id="bExp">Exportar</button><button class="grow" id="bImp">Importar</button></div>
      <input type="file" id="bFile" accept="application/json,.json" style="display:none">
    </div>

    <div class="window">
      <div class="window-title">Histórico do Sistema</div>
      <p class="small muted">Cada mudança de Rank, XP e penalidade com a regra aplicada.</p>
      <div class="audit">${auditList.map(a => `<div class="list-item"><b>${brDate(a.date)} · ${esc(AUDIT_LABEL[a.type] || a.type)}</b><div class="muted">${esc(a.rule)}</div><div>${esc(summary(a.result))}</div></div>`).join('')}</div>
    </div>

    <div class="window danger">
      <div class="window-title">Refazer calibração</div>
      <p class="small muted">Apaga todo o progresso deste aparelho e começa um novo Despertar. Exporte um backup antes.</p>
      <button class="danger block" id="reset">Apagar e recalibrar</button>
    </div>

    <div class="window">
      <div class="window-title">Sobre</div>
      <p class="small">Kage v1.2 · "Evolua nas sombras."</p>
      <p class="small muted">Referências: StrengthLevel (padrões de força), ACSM via Topend Sports (flexões), Cooper 1968 (12 min), Strand et al. 2014 (prancha), USPIS/BYU (abdominais, aproximado), questionários inspirados na Escala Breve de Autocontrole (Tangney et al., 2004). Exercícios: free-exercise-db (domínio público). Os personagens pertencem aos seus autores; uso pessoal.</p>
    </div>`;

  const drawRetest = () => { $('#rtBody', root).innerHTML = retestForm($('#rtDim', root).value); };
  drawRetest();
  $('#rtDim', root).onchange = drawRetest;

  $('#rAdd', root).onclick = () => {
    const r = declareRest(ctx.state, $('#rDate', root).value, $('#rType', root).value, today);
    if (r.error) return toast(r.error);
    ctx.set(r.state, 'Descanso declarado.');
    renderMore(ctx, root);
  };
  $$('[data-rc]', root).forEach(b => b.addEventListener('click', () => { ctx.set(cancelRest(ctx.state, b.dataset.rc, today)); renderMore(ctx, root); }));

  $('#rtGo', root).onclick = () => {
    const dim = $('#rtDim', root).value;
    const { tests, errors } = readRetest(root, dim, ctx.state.profile);
    if (errors.length) { $('#rtErr', root).innerHTML = errors.map(esc).join('<br>'); return; }
    const before = ctx.state.stages[dim];
    ctx.set(applyRetestResult(ctx.state, dim, tests, today));
    const after = ctx.state.stages[dim];
    toast(!after ? 'Resultado registrado.' : before === null ? `${DIM_LABELS[dim]} avaliada: ${stageInfo(after).name}.` : after > before ? `Subiu para ${stageInfo(after).name}!` : after < before ? `Caiu para ${stageInfo(after).name}.` : 'Nível confirmado.');
    renderMore(ctx, root);
  };

  $$('.gd', root).forEach(c => c.addEventListener('click', () => c.classList.toggle('on')));
  $('#sSave', root).onclick = () => {
    const min = num($('#sMin', root));
    if (!(min >= 10 && min <= 600)) return toast('Minutos livres: entre 10 e 600.');
    const gymDays = $$('.gd.on', root).map(c => Number(c.dataset.d));
    const hunterName = $('#sName', root).value.trim().slice(0, 24) || ctx.state.hunterName;
    ctx.set({ ...ctx.state, hunterName, settings: { ...ctx.state.settings, minutesPerDay: min, gymDays } }, 'Rotina salva.');
  };

  $('#bExp', root).onclick = () => {
    const blob = new Blob([JSON.stringify(ctx.state)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kage-backup-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#bImp', root).onclick = () => $('#bFile', root).click();
  $('#bFile', root).onchange = async ev => {
    const file = ev.target.files[0];
    if (!file) return;
    let obj;
    try { obj = JSON.parse(await file.text()); } catch { return toast('Arquivo não é um backup válido.'); }
    const v = validateImport(obj);
    if (!v.ok) return toast(v.error);
    if (!confirm('Substituir o progresso atual por este backup?')) return;
    ctx.set(ctx.closePending(obj), 'Backup importado.');
    ctx.go('status');
  };

  $('#reset', root).onclick = () => {
    if (!confirm('Apagar TODO o progresso deste aparelho?')) return;
    if (!confirm('Tem certeza? Isso não pode ser desfeito sem um backup.')) return;
    ctx.reset();
  };
}

const DIM_SHORT = { forca: 'Força', resistencia: 'Resist.', foco: 'Foco', disciplina: 'Discipl.' };

function fmtValue(v) {
  if (v === null || v === undefined) return '—';
  if (Array.isArray(v)) return v.join(' · ');
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${DIM_SHORT[k] || k} ${x === null ? '—' : x}`).join(', ');
  return String(v);
}

function summary(r) {
  if (!r || typeof r !== 'object') return String(r ?? '');
  return Object.entries(r).map(([k, v]) => `${k}: ${fmtValue(v)}`).join(' · ');
}

const inp = (id, label, ph = '') => `<div><label>${label}</label><input id="${id}" inputmode="decimal" placeholder="${ph}"></div>`;

function retestForm(dim) {
  if (dim === 'forca') return Object.entries(LIFT_RATIOS).map(([k, v]) => `<div class="q"><b>${esc(v.label)}</b><div class="field-row">${inp(`rk_${k}`, 'kg')}${inp(`rr_${k}`, 'reps')}</div></div>`).join('')
    + `<div class="field-row">${inp('rPush', 'Flexões')}${inp('rPull', 'Barras')}</div>`;
  if (dim === 'resistencia') return `<div class="field-row">${inp('rCooper', 'Cooper (m)')}<div><label>3 km (mm:ss)</label><input id="r3k" placeholder="18:30"></div></div>
    <div class="field-row">${inp('rPlank', 'Prancha (s)')}${inp('rSit', 'Abdominais 1 min')}</div>`;
  if (dim === 'foco') return `${inp('rFocus', 'Maior tempo de foco sem distração (min)')}<p class="small muted">O questionário da calibração é reaproveitado.</p>`;
  return `${inp('rDays', 'Dias de treino por semana (0–7)')}<p class="small muted">Após 14 dias, a Disciplina é medida pelas missões cumpridas.</p>`;
}

function readRetest(root, dim, profile) {
  const v = id => num($(`#${id}`, root));
  let tests = {};
  const errors = [];
  if (dim === 'forca') {
    const lifts = [];
    for (const k of Object.keys(LIFT_RATIOS)) {
      const kg = v(`rk_${k}`), reps = v(`rr_${k}`);
      if (kg === undefined && reps === undefined) continue;
      lifts.push({ lift: k, kg, reps });
    }
    tests = { lifts, pushups: v('rPush'), pullups: v('rPull') };
    if (!lifts.length && tests.pushups === undefined && tests.pullups === undefined) errors.push('Informe ao menos uma prova.');
  } else if (dim === 'resistencia') {
    tests = { cooperM: v('rCooper'), run3kSec: parseTime($('#r3k', root).value), plankSec: v('rPlank'), situps1min: v('rSit') };
    if (Object.values(tests).every(x => x === undefined)) errors.push('Informe ao menos uma prova.');
  } else if (dim === 'foco') {
    tests = { focusMin: v('rFocus') };
    if (tests.focusMin === undefined) errors.push('Informe o tempo de foco.');
  } else {
    tests = { trainDays: v('rDays') };
    if (tests.trainDays === undefined) errors.push('Informe os dias de treino.');
  }
  for (const k of Object.keys(tests)) if (tests[k] === undefined) delete tests[k];
  return { tests, errors: [...errors, ...validateCalibration(profile, tests)] };
}
