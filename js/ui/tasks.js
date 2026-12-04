import { esc, brDate, toast, $, $$ } from './dom.js';
import { addTask, toggleTask, removeTask, addGoal, completeGoal, removeGoal, GOAL_XP } from '../core/state.js';

export function renderTasks(ctx, root) {
  const s = ctx.state;
  const today = ctx.today();
  const tasks = s.tasks.filter(t => t.date === today || (!t.done && t.date < today));
  const goals = s.goals.filter(g => !g.done);
  const doneGoals = s.goals.filter(g => g.done).slice(-5).reverse();

  root.innerHTML = `
    <div class="page-head"><h1 class="page-title">Tarefas</h1><div class="page-sub">${tasks.filter(t => t.done).length} de ${tasks.length} concluídas hoje</div></div>
    <div class="window">
      <div class="window-title">Tarefas do dia</div>
      <div class="row"><input id="tNew" placeholder="Nova tarefa" maxlength="120"><button class="primary" id="tAdd">+</button></div>
      <p class="small muted" style="margin-top:6px">Tarefas concluídas contam para a missão de Disciplina de hoje.</p>
      ${tasks.map(t => `
        <div class="list-item row">
          <div class="mission ${t.done ? 'done' : ''}" style="border:0;padding:0;flex:1" data-toggle="${t.id}">
            <div class="chk">${t.done ? '✓' : ''}</div>
            <div class="grow"><div class="mt">${esc(t.title)}</div>${t.date < today ? `<div class="meta">Atrasada desde ${brDate(t.date)}</div>` : ''}</div>
          </div>
          <button class="small danger" data-del="${t.id}">✕</button>
        </div>`).join('') || '<p class="muted small">Nenhuma tarefa para hoje.</p>'}
    </div>
    <div class="window violet">
      <div class="window-title">Metas pessoais</div>
      <label>Meta</label><input id="gNew" placeholder="Ex.: ler 1 livro, tirar o CREA" maxlength="120">
      <label>Prazo (opcional)</label><input id="gDl" type="date">
      <button class="primary block" id="gAdd" style="margin-top:8px">Adicionar meta</button>
      <p class="small muted" style="margin-top:6px">Concluir uma meta vale ${GOAL_XP} XP. Metas não geram penalidade.</p>
      ${goals.map(g => `
        <div class="list-item row between">
          <div><b>${esc(g.title)}</b>${g.deadline ? `<div class="small ${g.deadline < today ? '' : 'muted'}" ${g.deadline < today ? 'style="color:#fca5a5"' : ''}>Prazo: ${brDate(g.deadline)}</div>` : ''}</div>
          <div class="row"><button class="small primary" data-goal="${g.id}">Concluir</button><button class="small danger" data-gdel="${g.id}">✕</button></div>
        </div>`).join('')}
      ${doneGoals.length ? `<details style="margin-top:8px"><summary>Concluídas</summary>${doneGoals.map(g => `<div class="small muted">✓ ${esc(g.title)} · ${brDate(g.doneDate)}</div>`).join('')}</details>` : ''}
    </div>`;

  const add = () => {
    const v = $('#tNew', root).value;
    if (!v.trim()) return;
    ctx.set(addTask(ctx.state, v, today));
    renderTasks(ctx, root);
    $('#tNew', root).focus();
  };
  $('#tAdd', root).onclick = add;
  $('#tNew', root).addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  $$('[data-toggle]', root).forEach(el => el.addEventListener('click', () => {
    const before = ctx.state.xpTotal;
    ctx.set(toggleTask(ctx.state, el.dataset.toggle, today));
    if (ctx.state.xpTotal > before) toast(`Missão de Disciplina concluída: +${ctx.state.xpTotal - before} XP`);
    renderTasks(ctx, root);
  }));
  $$('[data-del]', root).forEach(b => b.addEventListener('click', () => { ctx.set(removeTask(ctx.state, b.dataset.del)); renderTasks(ctx, root); }));
  $('#gAdd', root).onclick = () => {
    const v = $('#gNew', root).value;
    if (!v.trim()) return toast('Escreva a meta.');
    ctx.set(addGoal(ctx.state, v, $('#gDl', root).value, today));
    renderTasks(ctx, root);
  };
  $$('[data-goal]', root).forEach(b => b.addEventListener('click', () => {
    const before = ctx.state.xpTotal;
    ctx.set(completeGoal(ctx.state, b.dataset.goal, today));
    toast(`Meta concluída: +${ctx.state.xpTotal - before} XP`);
    renderTasks(ctx, root);
  }));
  $$('[data-gdel]', root).forEach(b => b.addEventListener('click', () => {
    if (confirm('Remover esta meta?')) { ctx.set(removeGoal(ctx.state, b.dataset.gdel)); renderTasks(ctx, root); }
  }));
}
