import { openDatabase, getAll, getOne, saveOne, deleteOne, seedIfEmpty, exportBackup, importBackup } from './db.js';
import { ROUTE_SEED, TASK_SEED } from './data.js';
import { createShiftRecord, localDateISO, dateLabel, filterRouteItems } from './model.js';
import { shareFiles, downloadFiles } from './photos.js';

const ACTIVE_KEY = 'plano-cozinha-active-shift';
const main = document.querySelector('#appMain');
const toastEl = document.querySelector('#toast');
let db;
let activeShift = null;
let currentView = 'shift';
let routeFilter = 'kitchen';
let pendingEvidence = [];
let toastTimer;

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const shiftTypeLabel = type => type === 'day' ? 'Diurno' : 'Noturno';
const shortTime = iso => iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
const makeLocalId = prefix => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;

function routeCheckSummary(item, record = {}) {
  const total = Math.max(1, Number(item.checksPerShift) || 1);
  const checks = Array.from({ length: total }, (_, index) => record.checks?.[index]?.status || (index === 0 ? record.status || 'pending' : 'pending'));
  const completed = checks.filter(status => status !== 'pending').length;
  const status = checks.includes('issue') ? 'issue' : checks.includes('adjusted') ? 'adjusted' : completed === 0 ? 'pending' : completed < total ? 'partial' : 'ok';
  const label = status === 'pending' ? 'Pendente' : status === 'partial' ? `${completed}/${total} conferida(s)` : status === 'issue' ? 'Problema' : status === 'adjusted' ? 'Ajustado' : 'Conforme';
  return { total, checks, completed, status, label };
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

async function saveShift(patch = {}) {
  if (!activeShift) return;
  activeShift = { ...activeShift, ...patch, updatedAt: new Date().toISOString() };
  await saveOne(db, 'shifts', activeShift);
}

async function loadActiveShift() {
  const id = localStorage.getItem(ACTIVE_KEY);
  activeShift = id ? await getOne(db, 'shifts', id) : null;
  if (id && !activeShift) localStorage.removeItem(ACTIVE_KEY);
}

function navTo(view) {
  currentView = view;
  pendingEvidence = view === 'routes' ? pendingEvidence : pendingEvidence;
  document.querySelectorAll('.nav-button').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function pageHeading(title, subtitle) {
  return `<div class="eyebrow">Plano de chão · Cozinha</div><h1 class="page-title">${title}</h1><p class="page-subtitle">${subtitle}</p>`;
}

function noShiftCard() {
  return `<section class="card"><h2>Abra um plantão primeiro</h2><p>Escolha Diurno ou Noturno para começar um registro novo. Os plantões anteriores ficam guardados no Histórico.</p><button class="primary" data-action="go-shift">Ir para Plantão</button></section>`;
}

function render() {
  document.querySelectorAll('.nav-button').forEach(button => button.classList.toggle('active', button.dataset.view === currentView));
  if (currentView === 'shift') renderShift();
  else if (currentView === 'kitchen') renderKitchen();
  else if (currentView === 'routes') renderRoutes();
  else if (currentView === 'tasks') renderTasks();
  else renderHistory();
}

function shiftFormMarkup() {
  return `<form id="newShiftForm" class="card stack">
    <div><span class="eyebrow">Novo registro</span><h2 style="margin:5px 0 2px">Começar plantão</h2><p>Um novo registro não apaga os anteriores.</p></div>
    <div class="field"><label for="shiftDate">Data do plantão</label><input id="shiftDate" name="date" type="date" value="${localDateISO()}" required></div>
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend style="font-size:12px;font-weight:700;margin-bottom:7px">Tipo de plantão</legend><div class="segmented"><label><input type="radio" name="type" value="day" required> Diurno</label><label><input type="radio" name="type" value="night"> Noturno</label></div></fieldset>
    <button class="primary" type="submit">Iniciar plantão</button>
  </form>`;
}

function renderShift() {
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Plantão', 'Abra um registro novo para hoje. Cada plantão fica salvo pela data e pelo turno.')}${shiftFormMarkup()}<section class="notice info">O app ainda não publica nem sincroniza entre aparelhos. Seus dados ficam neste celular; faça backup manual pelo Histórico.</section>`;
    document.querySelector('#newShiftForm').addEventListener('submit', createShiftFromForm);
    return;
  }
  const p = activeShift.projection || {};
  main.innerHTML = `${pageHeading('Plantão', 'Seu registro atual; os relatórios impressos continuam sendo a fonte das projeções e dos tempos.')}
    ${activeShift.date < localDateISO() ? `<section class="notice warn">Este plantão é de ${dateLabel(activeShift.date)}. Para começar hoje sem apagar o anterior, toque em “Novo plantão”.</section>` : ''}
    <section class="card"><div class="row"><div><span class="eyebrow">Em andamento</span><h2 style="margin:5px 0">${esc(activeShift.title)}</h2><p>Iniciado às ${shortTime(activeShift.createdAt)}</p></div><span class="tag good">${shiftTypeLabel(activeShift.type)}</span></div><div class="action-row" style="margin-top:13px"><button class="secondary" data-action="new-shift">Novo plantão</button><button class="quiet" data-action="finish-shift">Encerrar</button></div></section>
    <form id="projectionForm" class="card"><span class="eyebrow">Relatório impresso · semana -1</span><h2 style="margin-top:5px">Projeção do pico</h2><p>Anote o que você consultou no relatório. Isso não atualiza a folha A4 do chart.</p>
      <div class="grid-2"><div class="field"><label for="peakStart">Início do pico</label><input id="peakStart" name="peakStart" type="time" value="${esc(p.peakStart)}"></div><div class="field"><label for="peakEnd">Fim do pico</label><input id="peakEnd" name="peakEnd" type="time" value="${esc(p.peakEnd)}"></div></div>
      <div class="grid-2"><div class="field"><label for="projectedClients">Clientes projetados</label><input id="projectedClients" name="clients" type="number" inputmode="numeric" min="0" placeholder="Número" value="${esc(p.clients)}"></div><div class="field"><label for="projectedProducts">Produtos/sanduíches</label><input id="projectedProducts" name="products" type="number" inputmode="numeric" min="0" placeholder="Número" value="${esc(p.products)}"></div></div>
      <button class="primary" type="submit">Salvar projeção</button></form>
    <section class="card"><h2>Atalhos do plantão</h2><div class="grid-2"><button class="secondary" data-view="routes">Abrir rotas</button><button class="secondary" data-view="tasks">Ver tarefas</button></div><div class="divider"></div><button class="quiet" data-view="kitchen" style="width:100%">Resumo da Cozinha</button></section>
    <p class="footer-note">Chart e tempos: relatório impresso + seus registros manuais e mensagens pelo WhatsApp.</p>`;
  document.querySelector('#projectionForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await saveShift({ projection: { peakStart: form.get('peakStart'), peakEnd: form.get('peakEnd'), clients: form.get('clients'), products: form.get('products') } });
    showToast('Projeção salva neste celular.');
    render();
  });
  document.querySelector('[data-action="new-shift"]').addEventListener('click', () => {
    main.innerHTML = `${pageHeading('Novo plantão', 'O plantão atual será mantido no histórico.')}${shiftFormMarkup()}<button class="quiet" data-action="cancel-new" style="width:100%">Voltar ao plantão atual</button>`;
    document.querySelector('#newShiftForm').addEventListener('submit', createShiftFromForm);
    document.querySelector('[data-action="cancel-new"]').addEventListener('click', render);
  });
  document.querySelector('[data-action="finish-shift"]').addEventListener('click', () => {
    if (!confirm('Encerrar o plantão atual? O registro continuará no Histórico.')) return;
    localStorage.removeItem(ACTIVE_KEY);
    activeShift = null;
    showToast('Plantão encerrado e guardado no Histórico.');
    render();
  });
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => navTo(button.dataset.view)));
}

async function createShiftFromForm(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const record = createShiftRecord({ date: form.get('date'), type: form.get('type') });
  await saveOne(db, 'shifts', record);
  activeShift = record;
  localStorage.setItem(ACTIVE_KEY, record.id);
  pendingEvidence = [];
  showToast(`Plantão ${shiftTypeLabel(record.type)} iniciado.`);
  currentView = 'shift';
  render();
}

async function renderKitchen() {
  if (!activeShift) { main.innerHTML = `${pageHeading('Cozinha', 'Resumo e registros do plantão.')}${noShiftCard()}`; bindGoShift(); return; }
  const routes = await getAll(db, 'routes');
  const tasks = await getAll(db, 'tasks');
  const visibleRoutes = filterRouteItems(routes, 'kitchen');
  const checks = activeShift.routeChecks || {};
  const completeRoutes = visibleRoutes.filter(item => routeCheckSummary(item, checks[item.id]).completed === routeCheckSummary(item, checks[item.id]).total).length;
  const progress = activeShift.taskProgress || {};
  const visibleTasks = tasks.filter(task => task.appliesTo === 'all' || task.appliesTo === activeShift.type);
  const tasksDone = visibleTasks.filter(task => (progress[task.id]?.count || 0) >= (task.maxPerShift || 1)).length;
  const p = activeShift.projection || {};
  const waste = activeShift.waste || [];
  main.innerHTML = `${pageHeading('Cozinha', 'Resumo rápido do plantão ativo.')}
    <section class="card"><div class="row"><div><span class="eyebrow">${esc(activeShift.title)}</span><h2 style="margin:5px 0 0">Operação</h2></div><span class="tag good">${shiftTypeLabel(activeShift.type)}</span></div>
    <div class="metric-grid" style="margin-top:14px"><div class="metric"><span>Pico previsto</span><strong>${p.peakStart ? esc(p.peakStart) + (p.peakEnd ? `–${esc(p.peakEnd)}` : '') : '—'}</strong></div><div class="metric"><span>Clientes</span><strong>${p.clients || '—'}</strong></div><div class="metric"><span>Produtos</span><strong>${p.products || '—'}</strong></div></div></section>
    <div class="grid-2"><section class="card"><span class="eyebrow">Validades</span><h2 style="margin-top:7px">${completeRoutes}/${visibleRoutes.length}</h2><p>itens da rota Cozinha conferidos</p><button class="secondary small-button" data-view="routes" style="width:100%;margin-top:10px">Abrir rota</button></section><section class="card"><span class="eyebrow">Tarefas</span><h2 style="margin-top:7px">${tasksDone}/${visibleTasks.length}</h2><p>tarefas do plantão concluídas</p><button class="secondary small-button" data-view="tasks" style="width:100%;margin-top:10px">Abrir tarefas</button></section></div>
    <section class="card"><div class="row"><div><h2>Desperdício</h2><p>Somente produto e quantidade, para lançar no dashboard.</p></div><span class="tag">${waste.length} registro(s)</span></div>
      <form id="wasteForm" class="grid-2"><div class="field"><label for="wasteProduct">Produto</label><input id="wasteProduct" name="product" required placeholder="Produto"></div><div class="field"><label for="wasteQty">Quantidade</label><input id="wasteQty" name="quantity" type="number" min="0.01" step="0.01" inputmode="decimal" required placeholder="Qtd."></div><button class="primary" type="submit" style="grid-column:1/-1">Adicionar desperdício</button></form>
      ${waste.length ? `<div class="list">${waste.map((item,index)=>`<div class="list-item row"><div><h3>${esc(item.product)}</h3><div class="meta">Quantidade: ${esc(item.quantity)}</div></div><button class="danger small-button" data-delete-waste="${index}" aria-label="Remover ${esc(item.product)}">Remover</button></div>`).join('')}</div>` : '<p class="empty">Nenhum registro neste plantão.</p>'}</section>`;
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => navTo(button.dataset.view)));
  document.querySelector('#wasteForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const wasteNext = [...(activeShift.waste || []), { product: String(form.get('product')).trim(), quantity: String(form.get('quantity')) }];
    await saveShift({ waste: wasteNext });
    showToast('Desperdício registrado.');
    renderKitchen();
  });
  document.querySelectorAll('[data-delete-waste]').forEach(button => button.addEventListener('click', async () => {
    const waste = [...(activeShift.waste || [])]; waste.splice(Number(button.dataset.deleteWaste), 1); await saveShift({ waste }); renderKitchen();
  }));
}

function bindGoShift() { document.querySelector('[data-action="go-shift"]')?.addEventListener('click', () => navTo('shift')); }

function areaLabel(areas = []) { return areas.includes('kitchen') && areas.includes('general') ? 'Cozinha · Rota geral' : areas.includes('kitchen') ? 'Cozinha' : 'Rota geral'; }

async function renderRoutes() {
  if (!activeShift) { main.innerHTML = `${pageHeading('Rotas', 'Conferência de validades da Cozinha e da rota geral.')}${noShiftCard()}`; bindGoShift(); return; }
  const routes = await getAll(db, 'routes');
  const visible = filterRouteItems(routes, routeFilter);
  const checks = activeShift.routeChecks || {};
  const filterButton = (id, text) => `<button type="button" data-route-filter="${id}" class="${routeFilter === id ? 'selected' : ''}">${text}</button>`;
  main.innerHTML = `${pageHeading('Rotas e validades', 'A lista é editável. Registre a conferência; os padrões e prazos devem seguir a rotina oficial da loja.')}
    <div class="route-filter" aria-label="Filtrar itens">${filterButton('kitchen','Cozinha')}${filterButton('general','Rota geral')}${filterButton('all','Todos')}</div>
    <section class="notice info">As fotos ficam temporariamente nesta tela enquanto você prepara o compartilhamento; envie manualmente para o grupo “ROTA”. Depois de recarregar ou fechar, as fotos não ficam no histórico do app.</section>
    <div class="action-row" style="margin:10px 0"><button id="shareEvidence" class="secondary" ${pendingEvidence.length ? '' : 'disabled'}>Compartilhar ${pendingEvidence.length ? `(${pendingEvidence.length} foto(s))` : 'fotos'}</button><button id="clearEvidence" class="quiet" ${pendingEvidence.length ? '' : 'disabled'}>Limpar fotos</button></div>
    <div id="pendingEvidenceList" class="photo-list">${pendingEvidence.map(item=>`<div class="photo-file">${esc(item.name)} · ${esc(item.routeName)}</div>`).join('')}</div>
    <div class="list" style="margin-top:12px">${visible.length ? visible.map((item,index)=>{
      const summary = routeCheckSummary(item, checks[item.id]);
      const status = summary.status;
      const checkControls = summary.checks.map((value,checkIndex)=>`<div class="field" style="margin:8px 0"><label for="status-${esc(item.id)}-${checkIndex}">${esc(item.checkLabels?.[checkIndex] || `Conferência ${checkIndex+1} de ${summary.total}`)}</label><select class="status-select" id="status-${esc(item.id)}-${checkIndex}" data-route-status="${esc(item.id)}" data-check-index="${checkIndex}"><option value="pending" ${value==='pending'?'selected':''}>Pendente</option><option value="ok" ${value==='ok'?'selected':''}>Conforme</option><option value="adjusted" ${value==='adjusted'?'selected':''}>Ajustado</option><option value="issue" ${value==='issue'?'selected':''}>Problema</option></select></div>`).join('');
      return `<article class="list-item">
        <div class="row" style="align-items:flex-start"><div><h3>${esc(item.name)}</h3><div class="meta">${esc(item.location || 'Local não informado')} · ${areaLabel(item.areas)} · ${summary.total} conferência(s)/plantão</div></div><span class="tag ${status === 'ok' ? 'good' : status === 'issue' ? 'bad' : status === 'adjusted' ? 'warn' : status === 'partial' ? 'warn' : ''}">${summary.label}</span></div>
        ${item.note ? `<p style="margin-top:8px">${esc(item.note)}</p>` : ''}
        <div style="margin-top:8px">${checkControls}</div><button class="quiet small-button" data-route-edit="${esc(item.id)}">Editar item</button>
        <div class="action-row" style="margin-top:10px"><label class="secondary small-button" style="display:grid;place-items:center;text-align:center;cursor:pointer">Tirar/selecionar foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-photo-for="${esc(item.id)}"></label><button class="icon-button" data-route-up="${esc(item.id)}" aria-label="Mover ${esc(item.name)} para cima" ${index===0?'disabled':''}>↑</button><button class="icon-button" data-route-down="${esc(item.id)}" aria-label="Mover ${esc(item.name)} para baixo" ${index===visible.length-1?'disabled':''}>↓</button></div>
      </article>`;
    }).join('') : '<p class="empty">Nenhum item nesta rota. Você pode adicionar um.</p>'}</div>
    <details class="card"><summary style="font-weight:800;cursor:pointer">Adicionar item à rota</summary>${routeFormMarkup()}</details>
    <p class="footer-note">A ordem inicial veio das suas anotações e pode ser reordenada. Não é uma sequência oficial validada.</p>`;
  document.querySelectorAll('[data-route-filter]').forEach(button => button.addEventListener('click', () => { routeFilter = button.dataset.routeFilter; renderRoutes(); }));
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => navTo(button.dataset.view)));
  document.querySelectorAll('[data-route-status]').forEach(select => select.addEventListener('change', async () => {
    const id = select.dataset.routeStatus;
    const item = routes.find(route => route.id === id);
    const summary = routeCheckSummary(item, activeShift.routeChecks?.[id]);
    const savedChecks = summary.checks.map(status => ({ status }));
    savedChecks[Number(select.dataset.checkIndex)] = { status: select.value, updatedAt: new Date().toISOString() };
    const routeChecks = { ...(activeShift.routeChecks || {}), [id]: { checks: savedChecks } };
    await saveShift({ routeChecks });
    renderRoutes();
    showToast('Conferência salva.');
  }));
  document.querySelectorAll('[data-photo-for]').forEach(input => input.addEventListener('change', () => {
    const item = routes.find(route => route.id === input.dataset.photoFor);
    for (const file of Array.from(input.files || [])) if (file.type.startsWith('image/')) pendingEvidence.push({ file, name: file.name || 'Foto da câmera', routeName: item?.name || 'Rota' });
    renderRoutes();
    if (pendingEvidence.length) showToast('Foto pronta para compartilhar manualmente.');
  }));
  document.querySelector('#shareEvidence').addEventListener('click', async () => {
    const files = pendingEvidence.map(item => item.file);
    const result = await shareFiles(files, `Rota de Cozinha — ${activeShift.title}`);
    if (result.shared) { pendingEvidence = []; showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.'); renderRoutes(); }
    else if (result.cancelled) showToast('Compartilhamento cancelado; as fotos continuam selecionadas.');
    else { downloadFiles(files); showToast('Compatibilidade limitada: imagens baixadas para anexar manualmente no WhatsApp.'); }
  });
  document.querySelector('#clearEvidence').addEventListener('click', () => { pendingEvidence = []; renderRoutes(); });
  document.querySelectorAll('[data-route-edit]').forEach(button => button.addEventListener('click', () => editRoute(button.dataset.routeEdit)));
  document.querySelectorAll('[data-route-up],[data-route-down]').forEach(button => button.addEventListener('click', () => moveRoute(button.dataset.routeUp || button.dataset.routeDown, button.hasAttribute('data-route-up') ? -1 : 1)));
  document.querySelector('#routeForm').addEventListener('submit', addRoute);
}

function routeFormMarkup(item = null) {
  const areas = item?.areas || ['kitchen'];
  return `<form id="routeForm" class="stack" style="margin-top:12px"><input type="hidden" name="id" value="${esc(item?.id || '')}">
    <div class="field"><label>Nome do item</label><input name="name" required value="${esc(item?.name || '')}" placeholder="Ex.: tabela de validade"></div>
    <div class="grid-2"><div class="field"><label>Local</label><input name="location" value="${esc(item?.location || 'Cozinha')}" placeholder="Cozinha, câmara..."></div><div class="field"><label>Conferências no plantão</label><input name="checksPerShift" type="number" min="1" max="12" value="${esc(item?.checksPerShift || 1)}"></div></div>
    <div class="field"><label>Onde aparece</label><select name="areaMode"><option value="kitchen" ${areas.includes('kitchen')&&!areas.includes('general')?'selected':''}>Cozinha</option><option value="general" ${areas.includes('general')&&!areas.includes('kitchen')?'selected':''}>Rota geral</option><option value="both" ${areas.includes('general')&&areas.includes('kitchen')?'selected':''}>Cozinha e rota geral</option></select></div>
    <div class="field"><label>Rótulos das conferências (separados por vírgula)</label><input name="checkLabels" value="${esc((item?.checkLabels || []).join(', '))}" placeholder="Ex.: manhã, antes do fim da validade"><small class="meta">São lembretes visuais dentro do app, não alarmes/notificações automáticas.</small></div>
    <div class="field"><label>Observação opcional</label><input name="note" value="${esc(item?.note || '')}" placeholder="Somente se ajudar na conferência"></div>
    <button class="primary" type="submit">${item ? 'Salvar item' : 'Adicionar item'}</button>${item ? '<button class="danger" type="button" id="deleteRoute">Remover item</button>' : ''}</form>`;
}

async function addRoute(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const areaMode = form.get('areaMode');
  const areas = areaMode === 'both' ? ['kitchen','general'] : [areaMode];
  const all = await getAll(db, 'routes');
  const id = form.get('id') || makeLocalId('route');
  const existing = all.find(item => item.id === id);
  const checksPerShift = Math.max(1, Number(form.get('checksPerShift')) || 1);
  const checkLabels = String(form.get('checkLabels') || '').split(',').map(label => label.trim()).filter(Boolean).slice(0, checksPerShift);
  const item = { ...(existing || {}), id, name: String(form.get('name')).trim(), location: String(form.get('location')).trim() || 'Local não informado', areas, checksPerShift, checkLabels, note: String(form.get('note')).trim(), order: existing?.order ?? (Math.max(0, ...all.map(route => Number(route.order)||0)) + 10), editable: true, active: true, createdAt: existing?.createdAt || new Date().toISOString() };
  await saveOne(db, 'routes', item);
  pendingEvidence = [];
  showToast(existing ? 'Item atualizado.' : 'Item adicionado.');
  renderRoutes();
}

async function editRoute(id) {
  const item = await getOne(db, 'routes', id);
  if (!item) return;
  const host = document.querySelector('details.card');
  host.open = true;
  host.innerHTML = `<summary style="font-weight:800;cursor:pointer">Editar item da rota</summary>${routeFormMarkup(item)}`;
  document.querySelector('#routeForm').addEventListener('submit', addRoute);
  document.querySelector('#deleteRoute').addEventListener('click', async () => {
    if (!confirm(`Remover “${item.name}” da lista? O histórico do plantão não será apagado.`)) return;
    await deleteOne(db, 'routes', id);
    showToast('Item removido da lista.');
    renderRoutes();
  });
  host.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function moveRoute(id, delta) {
  const items = filterRouteItems(await getAll(db, 'routes'), routeFilter);
  const index = items.findIndex(item => item.id === id);
  const nextIndex = index + delta;
  if (index < 0 || nextIndex < 0 || nextIndex >= items.length) return;
  const first = items[index], second = items[nextIndex];
  const order = first.order; first.order = second.order; second.order = order;
  await Promise.all([saveOne(db,'routes',first), saveOne(db,'routes',second)]);
  renderRoutes();
}

function taskIsDue(task) {
  if (task.active === false) return false;
  if (task.appliesTo && task.appliesTo !== 'all' && task.appliesTo !== activeShift?.type) return false;
  if ((task.repeat === 'weekly' || task.repeat === 'once') && task.nextDue && activeShift?.date < task.nextDue) return false;
  return true;
}

async function renderTasks() {
  if (!activeShift) { main.innerHTML = `${pageHeading('Tarefas', 'Missões editáveis e atividades do plantão.')}${noShiftCard()}`; bindGoShift(); return; }
  const allTasks = await getAll(db, 'tasks');
  const tasks = allTasks.filter(taskIsDue).sort((a,b)=>String(a.title).localeCompare(String(b.title),'pt-BR'));
  const progress = activeShift.taskProgress || {};
  main.innerHTML = `${pageHeading('Tarefas do plantão', 'Marque missões, SMPs e rotinas. A conclusão é registrada apenas neste plantão.')}
    <section class="notice info">A lista detalhada dos checklists diurno/noturno ainda não foi cadastrada. Adicione tarefas conforme o padrão oficial da loja; não substituímos o PDF.</section>
    <div class="list">${tasks.length ? tasks.map(task=>{
      const current = progress[task.id]?.count || 0;
      const max = task.maxPerShift || 1;
      const done = current >= max;
      return `<article class="list-item"><div class="row"><div style="flex:1"><h3>${esc(task.title)}</h3><div class="meta">${task.repeat==='weekly'?'SMP semanal':task.repeat==='once'?'Uma vez':task.appliesTo==='day'?'Diurno':task.appliesTo==='night'?'Noturno':'Por plantão'}${task.nextDue?` · próxima data ${dateLabel(task.nextDue)}`:''}</div>${task.note?`<p>${esc(task.note)}</p>`:''}</div><span class="tag ${done?'good':''}">${current}/${max}</span></div>
      <div class="action-row" style="margin-top:11px"><button class="${done?'quiet':'secondary'} small-button" data-task-done="${esc(task.id)}" ${done?'disabled':''}>${task.type==='count'?`Marcar ${current===0?'1ª':'2ª'} vez como feita`:done?'Concluída':'Concluir'}</button><button class="quiet small-button" data-task-edit="${esc(task.id)}">Editar</button><button class="danger small-button" data-task-delete="${esc(task.id)}">Remover</button></div></article>`;
    }).join('') : '<p class="empty">Nenhuma tarefa prevista para este plantão. Adicione uma missão abaixo.</p>'}</div>
    <details class="card"><summary style="font-weight:800;cursor:pointer">Adicionar missão ou SMP</summary>${taskFormMarkup()}</details>`;
  document.querySelector('#taskForm').addEventListener('submit', addTask);
  document.querySelectorAll('[data-task-done]').forEach(button=>button.addEventListener('click',()=>completeTask(button.dataset.taskDone)));
  document.querySelectorAll('[data-task-delete]').forEach(button=>button.addEventListener('click',()=>removeTask(button.dataset.taskDelete)));
  document.querySelectorAll('[data-task-edit]').forEach(button=>button.addEventListener('click',()=>editTask(button.dataset.taskEdit)));
}

function taskFormMarkup(task = null) {
  return `<form id="taskForm" class="stack" style="margin-top:12px"><input type="hidden" name="id" value="${esc(task?.id || '')}">
    <div class="field"><label>Nome da tarefa</label><input name="title" required value="${esc(task?.title || '')}" placeholder="Ex.: missão recebida"></div>
    <div class="grid-2"><div class="field"><label>Aplicar a</label><select name="appliesTo"><option value="all" ${!task||task.appliesTo==='all'?'selected':''}>Todo plantão</option><option value="day" ${task?.appliesTo==='day'?'selected':''}>Diurno</option><option value="night" ${task?.appliesTo==='night'?'selected':''}>Noturno</option></select></div><div class="field"><label>Repetição</label><select name="repeat"><option value="shift" ${!task||task.repeat==='shift'?'selected':''}>Por plantão</option><option value="weekly" ${task?.repeat==='weekly'?'selected':''}>SMP semanal</option><option value="once" ${task?.repeat==='once'?'selected':''}>Uma vez</option></select></div></div>
    <div class="field"><label>Data prevista (obrigatória para semanal/uma vez)</label><input name="nextDue" type="date" value="${esc(task?.nextDue || '')}"></div>
    <div class="field"><label>Observação (opcional)</label><input name="note" value="${esc(task?.note || '')}" placeholder="Padrão ou instrução curta"></div>
    <button class="primary" type="submit">${task?'Salvar tarefa':'Adicionar tarefa'}</button>${task?'<button class="danger" type="button" id="deleteTaskEdit">Remover tarefa</button>':''}</form>`;
}

async function addTask(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const repeat = form.get('repeat');
  const nextDue = form.get('nextDue');
  if ((repeat === 'weekly' || repeat === 'once') && !nextDue) { showToast('Escolha a próxima data para essa tarefa.'); return; }
  const id = form.get('id') || makeLocalId('task');
  const all = await getAll(db,'tasks');
  const existing = all.find(item=>item.id===id);
  const task = { ...(existing||{}), id, title: String(form.get('title')).trim(), type: existing?.type || 'check', maxPerShift: existing?.maxPerShift || 1, appliesTo: form.get('appliesTo'), repeat, nextDue: nextDue || '', note: String(form.get('note')).trim(), editable: true, active: true, createdAt: existing?.createdAt || new Date().toISOString() };
  await saveOne(db,'tasks',task);
  showToast(existing?'Tarefa atualizada.':'Tarefa adicionada.');
  renderTasks();
}

async function completeTask(id) {
  const task = await getOne(db,'tasks',id);
  if (!task || !activeShift) return;
  const taskProgress = { ...(activeShift.taskProgress||{}) };
  const before = taskProgress[id]?.count || 0;
  const after = Math.min(task.maxPerShift || 1, before + 1);
  taskProgress[id] = { count: after, updatedAt: new Date().toISOString() };
  await saveShift({ taskProgress });
  if (task.repeat === 'weekly' && task.nextDue) {
    const [year,month,day] = task.nextDue.split('-').map(Number);
    const due = new Date(year,month-1,day+7);
    task.nextDue = localDateISO(due);
    await saveOne(db,'tasks',task);
  } else if (task.repeat === 'once') {
    task.active = false;
    await saveOne(db,'tasks',task);
  }
  showToast('Tarefa registrada.');
  renderTasks();
}

async function editTask(id) {
  const task = await getOne(db,'tasks',id);
  if (!task) return;
  const host = document.querySelector('details.card');
  host.open = true;
  host.innerHTML = `<summary style="font-weight:800;cursor:pointer">Editar tarefa</summary>${taskFormMarkup(task)}`;
  document.querySelector('#taskForm').addEventListener('submit',addTask);
  document.querySelector('#deleteTaskEdit').addEventListener('click',()=>removeTask(id));
  host.scrollIntoView({behavior:'smooth',block:'center'});
}

async function removeTask(id) {
  const task = await getOne(db,'tasks',id);
  if (!task || !confirm(`Remover “${task.title}” das tarefas futuras? O histórico já registrado permanece.`)) return;
  await deleteOne(db,'tasks',id);
  showToast('Tarefa removida.');
  renderTasks();
}

async function renderHistory() {
  const shifts = (await getAll(db,'shifts')).sort((a,b)=>String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  main.innerHTML = `${pageHeading('Histórico e backup', 'Cada plantão fica salvo neste aparelho; importe ou exporte um arquivo para transferir manualmente.')}
    <section class="card"><h2>Backup manual</h2><p>O arquivo inclui plantões, projeções, rotas, tarefas e desperdício. Fotos selecionadas para compartilhar não entram no backup; elas são enviadas manualmente ao WhatsApp.</p><div class="action-row"><button id="exportBackup" class="secondary">Exportar backup</button><label class="quiet" style="display:grid;place-items:center;text-align:center;border-radius:12px;font-weight:750;cursor:pointer">Importar backup<input id="importBackup" class="sr-only" type="file" accept="application/json,.json"></label></div></section>
    <section class="card"><div class="row"><h2>Plantões salvos</h2><span class="tag">${shifts.length}</span></div>${shifts.length?`<div class="list">${shifts.map(shift=>`<div class="list-item history-item"><div><h3>${esc(shift.title)}</h3><p>${shift.id===activeShift?.id?'Aberto agora · ':''}Atualizado ${shortTime(shift.updatedAt || shift.createdAt)}</p></div><button class="secondary small-button" data-open-shift="${esc(shift.id)}">Abrir</button></div>`).join('')}</div>`:'<p class="empty">Seus plantões aparecerão aqui depois que você iniciar um.</p>'}</section>
    <section class="notice info">Sem backend, o Moto G34 e o iPhone mantêm históricos separados. Para levar os dados a outro celular, exporte o backup e importe nele.</section>`;
  document.querySelector('#exportBackup').addEventListener('click', async()=>{
    const backup=await exportBackup(db);
    const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob); const link=document.createElement('a'); link.href=url; link.download=`plano-de-chao-backup-${localDateISO()}.json`; link.click(); URL.revokeObjectURL(url); showToast('Backup exportado. Guarde o arquivo em local seguro.');
  });
  document.querySelector('#importBackup').addEventListener('change',async event=>{
    const file=event.target.files?.[0]; if(!file)return;
    try { const counts=await importBackup(db,await file.text()); showToast(`Backup importado: ${counts.shifts} plantão(ões), ${counts.routes} rotas, ${counts.tasks} tarefas.`); await loadActiveShift(); renderHistory(); }
    catch(error){ showToast(error.message || 'Não foi possível importar o backup.'); }
    event.target.value='';
  });
  document.querySelectorAll('[data-open-shift]').forEach(button=>button.addEventListener('click',async()=>{
    const shift=await getOne(db,'shifts',button.dataset.openShift); if(!shift)return;
    activeShift=shift; localStorage.setItem(ACTIVE_KEY,shift.id); currentView='shift'; showToast(`Aberto: ${shift.title}`); render();
  }));
}

async function start() {
  try {
    db = await openDatabase();
    await seedIfEmpty(db, ROUTE_SEED, TASK_SEED);
    await loadActiveShift();
    document.querySelectorAll('.nav-button').forEach(button=>button.addEventListener('click',()=>navTo(button.dataset.view)));
    window.addEventListener('online',updateNetworkBadge);
    window.addEventListener('offline',updateNetworkBadge);
    updateNetworkBadge();
    render();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(()=>{});
  } catch (error) {
    main.innerHTML = `${pageHeading('Não foi possível iniciar', 'O navegador não liberou o armazenamento local necessário.') }<section class="notice">${esc(error.message)} Abra o projeto em um navegador compatível e habilite o armazenamento local.</section>`;
  }
}

function updateNetworkBadge() {
  const badge=document.querySelector('#networkBadge');
  const online=navigator.onLine;
  badge.textContent=online?'Online':'Offline';
  badge.classList.toggle('offline',!online);
}

start();
