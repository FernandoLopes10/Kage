import { esc, brDate } from './dom.js';
import { stageInfo } from '../core/scale.js';
import { DIMENSIONS, DIM_LABELS } from '../core/rank.js';
import { levelFromXp, streakMultiplier, RECIDIVISM_NAMES } from '../core/progress.js';
import { bodyMetrics } from '../core/scoring.js';
import { S_MONTHS } from '../data/characters.js';

export function renderStatus(ctx, root) {
  const s = ctx.state;
  const today = ctx.today();
  const ov = s.overall;
  const info = stageInfo(ov.stage);
  const lv = levelFromXp(s.xp);
  const blocked = s.bonusBlockedUntil && today <= s.bonusBlockedUntil;
  const mult = streakMultiplier(s.streak, blocked);
  const bm = bodyMetrics(s.profile);
  const rec = s.recidivism || 0;
  const recClass = rec >= 4 ? 'danger' : rec >= 2 ? 'warn' : rec === 1 ? 'info' : 'ok';

  const balanceBox = ov.balance === 'ok' ? '' : `
    <div class="window ${ov.balance === 'travado' ? 'danger' : 'warn'}">
      <div class="window-title">${ov.balance === 'travado' ? 'Promoção travada' : 'Aviso de desequilíbrio'}</div>
      <p>${esc(DIM_LABELS[ov.weakest])} está ${ov.gap} classes abaixo de ${esc(DIM_LABELS[ov.strongest])}.
      ${ov.balance === 'travado' ? 'O Rank geral não sobe até a diferença diminuir.' : 'Uma missão de equilíbrio foi adicionada.'}</p>
      <p class="small muted">Missões de ${esc(DIM_LABELS[ov.strongest])}: −50% de XP · ${esc(DIM_LABELS[ov.weakest])}: +50% de XP.</p>
    </div>`;

  const dims = DIMENSIONS.map(d => {
    const st = stageInfo(s.stages[d]);
    const sp = (s.sProg && s.sProg[d]) || {};
    const nextS = [16, 17, 18].find(x => !sp[`s${x}`]);
    const sLine = s.scores[d] >= 90 && nextS
      ? `<div class="small muted">Classe S: ${sp.days || 0}/${S_MONTHS[nextS] * 30} dias p/ ${esc(stageInfo(nextS).name)}</div>` : '';
    return `
      <div class="dim ${d === ov.weakest && ov.balance !== 'ok' ? 'weak' : ''} ${s.sealed[d] ? 'sealed' : ''}">
        <div class="row between"><span class="name">${DIM_LABELS[d]}</span>${s.sealed[d] ? '<span class="badge warn">Selado</span>' : ''}</div>
        <div class="stage">${st.className} · ${st.stage}</div>
        <div class="char">${esc(st.name)}</div>
        <div class="bar"><span style="width:${s.scores[d]}%"></span></div>
        <div class="small muted">Nota ${s.scores[d]}/100</div>${sLine}
      </div>`;
  }).join('');

  const sealedAny = DIMENSIONS.some(d => s.sealed[d]);

  root.innerHTML = `
    <div class="window">
      <div class="window-title">Status <span class="muted">${brDate(today)}</span></div>
      <div class="rank-hero">
        <div class="small muted">RANK GERAL</div>
        <div class="rank-class">${info.className}</div>
        <div class="rank-name">${esc(info.name)}</div>
        <div class="rank-anime">${esc(info.anime || 'Ainda sem despertar de verdade')}</div>
        <div class="stage-pill">Estágio ${info.stage} de 18</div>
      </div>
    </div>
    ${rec >= 4 ? `<div class="window danger"><div class="window-title">${rec === 5 ? 'Zona de Penalidade' : 'Perigo'}</div>
      <p>${rec === 5 ? 'Cumpra a Missão de Penalidade em até 24 h ou a sua Disciplina cai 1 estágio.' : 'Mais uma falha leva à Zona de Penalidade. Bônus bloqueados.'}</p></div>` : ''}
    ${balanceBox}
    ${sealedAny ? `<div class="window warn"><div class="window-title">Dimensão selada</div><p>14 dias sem registro. Faça o reteste em <a href="#mais" style="color:var(--glow)">Mais → Reteste</a> para confirmar o nível.</p></div>` : ''}
    <div class="window">
      <div class="window-title">Nível ${lv.level}</div>
      <div class="bar"><span style="width:${Math.round((lv.into / lv.need) * 100)}%"></span></div>
      <div class="row between small"><span>${lv.into}/${lv.need} XP</span><span class="muted">Total histórico: ${s.xpTotal} XP</span></div>
      ${s.xpDebt ? `<p class="small" style="color:#fca5a5;margin-top:6px">Dívida de XP: ${s.xpDebt} (paga antes de contar para o nível)</p>` : ''}
      <div class="row wrap" style="margin-top:8px">
        <span class="badge info">Sequência: ${s.streak} dia${s.streak === 1 ? '' : 's'} · x${mult.toFixed(1)}${blocked ? ' (bloqueado)' : ''}</span>
        <span class="badge ${recClass}">Reincidência: ${RECIDIVISM_NAMES[rec]}</span>
      </div>
      ${s.titles.length ? `<div class="row wrap" style="margin-top:8px">${s.titles.map(t => `<span class="badge warn">★ ${esc(t)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="window">
      <div class="window-title">Dimensões</div>
      <div class="grid2">${dims}</div>
    </div>
    <div class="window">
      <div class="window-title">Corpo</div>
      <div class="row between"><span>IMC</span><b>${bm.imc} · ${esc(bm.imcLabel)}</b></div>
      ${bm.rce !== null ? `<div class="row between"><span>Cintura/altura</span><b>${bm.rce} · ${esc(bm.rceLabel)}</b></div>` : ''}
      <p class="small muted" style="margin-top:6px">O IMC não separa músculo de gordura; a relação cintura/altura (ideal &lt; 0,5) complementa.</p>
    </div>`;
}
