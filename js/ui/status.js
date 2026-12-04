import { esc } from './dom.js';
import { stageInfo } from '../core/scale.js';
import { DIMENSIONS, DIM_LABELS } from '../core/rank.js';
import { levelFromXp, streakMultiplier, RECIDIVISM_NAMES } from '../core/progress.js';
import { bodyMetrics } from '../core/scoring.js';
import { missingCategories } from '../core/evaluation.js';
import { S_MONTHS } from '../data/characters.js';

function stageBar(stage) {
  return Array.from({ length: 18 }, (_, i) => {
    const n = i + 1;
    const cls = [n > 15 ? 's' : '', n < stage ? 'on' : '', n === stage ? 'cur' : ''].join(' ');
    return `<i class="${cls}"></i>`;
  }).join('');
}

export function renderStatus(ctx, root) {
  const s = ctx.state;
  const today = ctx.today();
  const ov = s.overall;
  const info = stageInfo(ov.stage);
  const next = ov.stage < 18 ? stageInfo(ov.stage + 1) : null;
  const lv = levelFromXp(s.xp);
  const blocked = s.bonusBlockedUntil && today <= s.bonusBlockedUntil;
  const mult = streakMultiplier(s.streak, blocked);
  const bm = bodyMetrics(s.profile);
  const rec = s.recidivism || 0;
  const pend = missingCategories(s);

  const alerts = [];
  if (rec >= 4) alerts.push(`<div class="window danger"><div class="window-title">${rec === 5 ? 'Zona de Penalidade' : 'Perigo'}</div>
    <p>${rec === 5 ? 'Cumpra a Missão de Penalidade em até 24 h ou a sua Disciplina cai 1 estágio.' : 'Mais uma falha leva à Zona de Penalidade. Bônus bloqueados.'}</p></div>`);
  if (ov.balance !== 'ok') alerts.push(`<div class="window ${ov.balance === 'travado' ? 'danger' : 'warn'}">
    <div class="window-title">${ov.balance === 'travado' ? 'Promoção travada' : 'Desequilíbrio detectado'}</div>
    <p>${esc(DIM_LABELS[ov.weakest])} está ${ov.gap} classes abaixo de ${esc(DIM_LABELS[ov.strongest])}. ${ov.balance === 'travado' ? 'O Rank geral não sobe até a diferença diminuir.' : 'Uma missão de equilíbrio foi adicionada.'}</p>
    <p class="small muted">${esc(DIM_LABELS[ov.strongest])}: −50% XP · ${esc(DIM_LABELS[ov.weakest])}: +50% XP</p></div>`);
  if (DIMENSIONS.some(d => s.sealed[d] && s.scores[d] !== null)) alerts.push(`<div class="window warn"><div class="window-title">Dimensão selada</div>
    <p>14 dias sem registro. Faça o reteste em <a href="#mais">Mais → Avaliação</a> para confirmar o nível.</p></div>`);
  if (pend.length) alerts.push(`<div class="window warn"><div class="window-title">Avaliação pendente</div>
    <p>${pend.length} teste${pend.length > 1 ? 's' : ''} sem resultado: ${pend.map(c => `${esc(DIM_LABELS[c.dim])} (${esc(c.label)})`).join(', ')}. O Rank é provisório até lá.</p>
    <a class="btn small primary" href="#missoes">Ver missões de avaliação</a></div>`);

  const dims = DIMENSIONS.map(d => {
    const sc = s.scores[d];
    if (sc === null || sc === undefined) {
      return `<div class="dimx"><div class="ring none"><span>?</span></div><div class="grow"><div class="dn">${DIM_LABELS[d]}</div><div class="dc w">não avaliada</div></div></div>`;
    }
    const st = stageInfo(s.stages[d]);
    const status = s.status ? s.status[d] : 'avaliada';
    const weak = ov.balance !== 'ok' && d === ov.weakest;
    const color = weak ? 'var(--gold)' : d === ov.strongest && ov.balance !== 'ok' ? 'var(--mag)' : 'var(--cyan)';
    const sp = (s.sProg && s.sProg[d]) || {};
    const nextS = [16, 17, 18].find(x => !sp[`s${x}`]);
    const sub = s.sealed[d] ? '<span class="dc w">selada</span>'
      : weak ? '<span class="dc w">ponto fraco</span>'
      : status === 'provisoria' ? `<span class="dc w">${esc(st.name)} · provisória</span>`
      : sc >= 90 && nextS ? `<span class="dc">S: ${sp.days || 0}/${S_MONTHS[nextS] * 30} dias</span>`
      : `<span class="dc">${esc(st.name)}</span>`;
    return `<div class="dimx"><div class="ring" style="--p:${sc};--c:${color}"><span>${st.className}${st.stage}</span></div>
      <div class="grow"><div class="dn">${DIM_LABELS[d]}</div>${sub}</div></div>`;
  }).join('');

  root.innerHTML = `
    <div class="hero">
      <div class="hero-ghost">${info.className}</div>
      <div class="kicker">Rank geral · classe ${info.className}${ov.provisional ? '<span class="prov">PROVISÓRIO</span>' : ''}</div>
      <div class="hero-name">${esc(info.name)}</div>
      <div class="hero-anime">${esc(info.anime || 'Ainda sem despertar de verdade')}</div>
      <div class="stage-row"><span>ESTÁGIO ${String(info.stage).padStart(2, '0')}/18</span><span>${next ? `PRÓX: ${esc(next.name.toUpperCase())}` : 'TOPO DO SISTEMA'}</span></div>
      <div class="seg">${stageBar(info.stage)}</div>
      <div class="pills">
        <span class="pill">${s.streak} dia${s.streak === 1 ? '' : 's'} seguidos · x${mult.toFixed(1)}${blocked ? ' (bloqueado)' : ''}</span>
        <span class="pill ${rec >= 4 ? 'd' : rec >= 2 ? 'w' : 'm'}">${RECIDIVISM_NAMES[rec]}</span>
        ${s.xpDebt ? `<span class="pill d">Dívida ${s.xpDebt} XP</span>` : ''}
        ${s.titles.map(t => `<span class="pill w">★ ${esc(t)}</span>`).join('')}
      </div>
    </div>
    ${alerts.join('')}
    <div class="card">
      <div class="window-title"><span>Dimensões</span><b>${lv.into}/${lv.need} XP</b></div>
      <div class="bar"><span style="width:${Math.round((lv.into / lv.need) * 100)}%"></span></div>
      <div class="small muted" style="margin:-2px 0 14px">Nível ${lv.level} · total histórico ${s.xpTotal.toLocaleString('pt-BR')} XP</div>
      <div class="dims">${dims}</div>
    </div>
    <div class="card">
      <div class="window-title"><span>Corpo</span></div>
      <div class="row between"><span>IMC</span><b>${bm.imc} · ${esc(bm.imcLabel)}</b></div>
      ${bm.rce !== null ? `<div class="row between" style="margin-top:6px"><span>Cintura/altura</span><b>${bm.rce} · ${esc(bm.rceLabel)}</b></div>` : ''}
      <p class="small muted" style="margin-top:8px">O IMC não separa músculo de gordura; a relação cintura/altura (ideal &lt; 0,5) complementa.</p>
    </div>`;
}
