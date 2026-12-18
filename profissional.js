'use strict';
(() => {
const integrado = location.protocol === 'file:' && window.parent !== window &&
  new URLSearchParams(location.search).get('integrado') === '1';
if (location.protocol === 'file:' && !integrado) {
  location.replace('index.html#equipe');
  return;
}
// Regras da agenda local. Esta seção é igual nos dois scripts para manter os seis arquivos independentes.
const AgendaLocal = (() => {
  const tipos = Object.freeze({individual:'Individual',familia:'Família',grupo:'Grupo',instituicao:'Instituição'});
  const tipoVisita = v => tipos[v.visit_type] || 'Grupo';
  const nomeVisita = v => v.group_name || v.contact;
  const minimo = t => ['familia','grupo'].includes(t)?2:1;
  const chave = 'jardim-agenda-visitas-duas-areas-v1';
  const fuso = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Fortaleza', dateStyle:'short', timeStyle:'short'});
  const agora = () => { const [today,clock] = fuso.format(new Date()).split(' '); return {today,clock}; };
  const diaSemana = dia => (new Date(dia+'T12:00:00Z').getUTCDay()+6)%7;
  const comparar = (a,b) => a.day.localeCompare(b.day)||a.start.localeCompare(b.start);
  const cruza = (a,b) => a.start<b.end&&b.start<a.end;
  const falha = mensagem => { throw new Error(mensagem); };
  function inicial() {
    const dados = {groups:[],slots:[],blocks:[],visits:[],serial:0};
    for (let weekday=0;weekday<5;weekday++) {
      for (const [start,end,capacity] of [['08:00','09:00',25],['09:30','10:30',30],['11:00','12:00',20],['14:00','15:00',35]])
        dados.slots.push({id:++dados.serial,weekday,start,end,capacity});
    }
    return dados;
  }
  function salvar(d) {
    try { localStorage.setItem(chave,JSON.stringify(d)); }
    catch { falha('Não foi possível salvar neste navegador. Abra o arquivo em uma janela comum do Chrome ou Edge.'); }
  }
  function ler() {
    let texto;
    try { texto=localStorage.getItem(chave); }
    catch { falha('O navegador bloqueou o armazenamento local da agenda.'); }
    if (!texto) return inicial();
    try {
      const d=JSON.parse(texto);
      if (Number.isSafeInteger(d.serial)&&['groups','slots','blocks','visits'].every(k=>Array.isArray(d[k]))) return d;
    } catch {}
    falha('Os dados da agenda local não puderam ser lidos.');
  }
  function texto(b,k,label,max,obrigatorio=true) {
    const v=typeof b[k]==='string'?b[k].trim():'';
    if ((obrigatorio&&!v)||v.length>max) falha('Confira '+label+' (máximo de '+max+' caracteres).');
    return v;
  }
  function numero(b,k,label,min=1,max=100000) {
    if (!Number.isSafeInteger(b[k])||b[k]<min||b[k]>max) falha(label+' deve ser um número inteiro entre '+min+' e '+max+'.');
    return b[k];
  }
  function data(b) {
    const v=b.day, d=new Date(v+'T12:00:00Z');
    if (typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(+d)||d.toISOString().slice(0,10)!==v) falha('Informe uma data válida.');
    return v;
  }
  function intervalo(b) {
    const {start,end}=b, re=/^([01]\d|2[0-3]):[0-5]\d$/;
    if (typeof start!=='string'||typeof end!=='string'||!re.test(start)||!re.test(end)||start>=end)
      falha('Informe horários válidos, com o término depois do início.');
    return {start,end};
  }
  function existe(lista,id) {
    return lista.find(i=>i.id===id)||falha('Registro não encontrado.');
  }
  function telefone(b) {
    const phone=texto(b,'phone','o telefone',35);
    if (!/^[\d()+.\s-]+$/.test(phone)||![10,11].includes(phone.replace(/\D/g,'').length)) falha('Informe um telefone válido com DDD.');
    return phone;
  }
  function contato(b) { return {contact:texto(b,'contact','o responsável',160),phone:telefone(b)}; }
  function grupo(b) { return {name:texto(b,'name','o nome do grupo',160),...contato(b)}; }
  function grupoAtivo(d,id) {
    const g=existe(d.groups,id);
    if (g.removed) falha('O grupo foi apagado. Escolha outro ou cadastre um novo.');
    return g;
  }
  function passado(day,start) { const {today,clock}=agora(); return day<today||(day===today&&start<=clock); }
  // Saldo calculado a partir das reservas; cancelar ou mover não exige atualizar contadores.
  function restantes(d,day,slot,ignore){
    const usadas=d.visits.reduce((total,v)=>total+(
      v.id!==ignore && v.day===day && v.status!=='cancelada' && cruza(v,slot) ? v.expected : 0),0);
    return Math.max(0,slot.capacity-usadas);
  }
  function vagas(n){return n===1?'1 vaga':n+' vagas';}
  function conflito(d,day,slot,ignore) { return d.visits.some(v=>v.id!==ignore&&v.day===day&&v.status!=='cancelada'&&cruza(v,slot)); }
  function bloqueado(d,day,slot) { return d.blocks.some(b=>b.day===day&&cruza(b,slot)); }
  function livres(d,day) {
    return d.slots.filter(s=>s.weekday===diaSemana(day)&&!passado(day,s.start)&&!bloqueado(d,day,s))
      .sort((a,b)=>a.start.localeCompare(b.start)).map(s=>({id:s.id,start:s.start,end:s.end,capacity:s.capacity,remaining:restantes(d,day,s)}));
  }
  function escolher(d,b,qtd,ignorar) {
    const day=data(b), s=existe(d.slots,numero(b,'slot_id','O horário'));
    if (diaSemana(day)!==s.weekday||passado(day,s.start)||bloqueado(d,day,s))
      falha('Este horário não está mais disponível. Consulte outra vaga.');
    const saldo=restantes(d,day,s,ignorar);
    if (!saldo) falha('Horário esgotado. Escolha outro horário.');
    if (qtd>saldo) falha('Não há vagas suficientes. Disponibilidade atual: '+vagas(saldo)+'.');
    return {day,start:s.start,end:s.end,slot_id:s.id,capacity:s.capacity};
  }
  function protocolo() {
    return 'VIS-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
  }
  function executar(acao,b={}) {
    const d=ler();
    if (acao==='state') return {
      user:'funcionario',...agora(),groups:d.groups.filter(g=>!g.removed).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')),
      slots:d.slots.sort((a,b)=>a.weekday-b.weekday||a.start.localeCompare(b.start)),blocks:d.blocks.sort(comparar),visits:d.visits.sort(comparar)
    };
    if (acao==='disponiveis') return livres(d,data(b));
    let retorno;
    if (acao==='group') {
      const g=grupo(b);
      if ('id' in b) Object.assign(grupoAtivo(d,b.id),g);
      else d.groups.push({id:++d.serial,...g});
    } else if (acao==='removegroup') grupoAtivo(d,b.id).removed=true;
    else if (acao==='slot') {
      const horario={weekday:numero(b,'weekday','O dia da semana',0,6),...intervalo(b),capacity:numero(b,'capacity','A capacidade')};
      const atual='id' in b?existe(d.slots,b.id):null;
      const ativas=d.visits.filter(v=>v.slot_id===atual?.id&&v.status==='agendada');
      if (d.slots.some(s=>s.id!==atual?.id&&s.weekday===horario.weekday&&cruza(s,horario)))
        falha('Já existe um horário sobreposto nesse dia da semana.');
      const porData=new Map();
      for(const v of ativas){
        const total=(porData.get(v.day)||0)+v.expected;
        if(total>horario.capacity) falha('Total já reservado em '+v.day.split('-').reverse().join('/')+': '+vagas(total)+'.');
        porData.set(v.day,total);
      }
      if (ativas.some(v=>atual.weekday!==horario.weekday||atual.start!==horario.start||atual.end!==horario.end))
        falha('Existem reservas nesse horário. Ajuste essas visitas antes de alterar a grade.');
      if (atual) {
        Object.assign(atual,horario);
        ativas.forEach(v=>{v.capacity=horario.capacity;});
      } else d.slots.push({id:++d.serial,...horario});
    } else if (acao==='block') {
      const day=data(b), horario=intervalo(b), reason=texto(b,'reason','o motivo',300);
      if (day<agora().today) falha('Escolha hoje ou uma data futura.');
      if (conflito(d,day,horario)) falha('Este período tem uma visita reservada.');
      if (bloqueado(d,day,horario)) falha('Já existe um bloqueio nesse período.');
      d.blocks.push({id:++d.serial,day,...horario,reason});
    } else if (acao==='unblock') {
      const atual=existe(d.blocks,b.id);
      d.blocks=d.blocks.filter(v=>v.id!==atual.id);
    } else if (acao==='create'||acao==='reservar') {
      const visit_type=b.visit_type || 'grupo';
      if (!Object.hasOwn(tipos,visit_type)) falha('Selecione um tipo de visita válido.');
      const expected=visit_type==='individual'?1:numero(b,'expected','A quantidade prevista',minimo(visit_type));
      const horario=escolher(d,b,expected), notes=texto(b,'notes','as observações',1000,false);
      let g=null, nome='', pessoa;
      if (visit_type!=='individual'&&acao==='create'&&'group_id' in b) {
        g=grupoAtivo(d,b.group_id); nome=g.name; pessoa={contact:g.contact,phone:g.phone};
      } else {
        pessoa=contato(b);
        if (visit_type!=='individual') {
          nome=texto(b,'name','o nome da instituição ou do grupo',160,visit_type==='instituicao');
          if (nome) {
            g=d.groups.find(row=>!row.removed&&row.name.toLowerCase()===nome.toLowerCase()&&
              row.contact.toLowerCase()===pessoa.contact.toLowerCase()&&row.phone.replace(/\D/g,'')===pessoa.phone.replace(/\D/g,''));
            if (!g) { g={id:++d.serial,name:nome,...pessoa}; d.groups.push(g); }
          }
        }
      }
      const visita={id:++d.serial,code:protocolo(),group_id:g?.id??null,group_name:nome,...pessoa,visit_type,
        ...horario,expected,notes,status:'agendada',actual:null,reason:null,origin:acao==='reservar'?'publico':'equipe',moves:[]};
      d.visits.push(visita);
      const {code,group_name,contact,day,start,end}=visita;
      retorno={code,group_name,contact,day,start,end,expected,visit_type,remaining:restantes(d,day,visita)};
    } else {
      const v=existe(d.visits,b.id);
      if (v.status!=='agendada') falha('Somente visitas agendadas podem ser modificadas.');
      if (acao==='edit') Object.assign(v,contato(b),{notes:texto(b,'notes','as observações',1000,false)});
      else if (acao==='move') {
        const h=escolher(d,b,v.expected,v.id);
        if (h.day===v.day&&h.slot_id===v.slot_id) falha('Selecione um horário diferente do atual.');
        v.moves.push({day:v.day,start:v.start,end:v.end,changedAt:new Date().toISOString()});
        Object.assign(v,h);
      } else if (acao==='cancel') {
        v.reason=texto(b,'reason','o motivo de cancelamento',300);
        v.status='cancelada';
      } else if (acao==='finish') {
        const {today,clock}=agora();
        if (v.day>today||(v.day===today&&v.end>clock)) falha('Registre o resultado após o fim da visita.');
        if (!['realizada','ausente'].includes(b.status)) falha('Informe a situação da visita.');
        v.actual=b.status==='realizada'?numero(b,'actual','A quantidade efetiva',1,v.capacity):0;
        v.status=b.status;
      } else falha('Operação indisponível.');
    }
    salvar(d);
    return retorno;
  }
  return {chave,agora,executar,tipos,tipoVisita,nomeVisita,minimo,restantes,vagas};
})();


const icons = {
  external: '<path d="M10 6H5v13h13v-5M13 4h7v7m0-7-9 9"/>',

  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/>',
  list: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-3-11a4 4 0 0 1 0 8"/><circle cx="9" cy="8" r="4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M4 3v17h17M9 16v-4m5 4V8m5 8V5"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3m11-8h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  print: '<path d="M6 8V3h12v5M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const $ = (selector, parent = document) => parent.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const statuses = {agendada: 'Agendada', realizada: 'Realizada', cancelada: 'Cancelada', ausente: 'Não compareceu'};
const weekdays = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const dateObj = day => new Date(day + 'T12:00:00Z');
const iso = day => day.toISOString().slice(0, 10);
const addDays = (day, amount) => {
  const date = dateObj(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return iso(date);
};
const weekday = day => (dateObj(day).getUTCDay() + 6) % 7;
const fmt = (day, options) => new Intl.DateTimeFormat('pt-BR', {...options, timeZone: 'UTC'}).format(dateObj(day));
const shortDate = day => fmt(day, {day: '2-digit', month: '2-digit'});
const fullDate = day => fmt(day, {day: '2-digit', month: '2-digit', year: 'numeric'});
const monthStart = day => day.slice(0, 7) + '-01';
const shiftMonth = (day, amount) => {
  const date = dateObj(monthStart(day));
  date.setUTCMonth(date.getUTCMonth() + amount);
  return iso(date);
};
const monthEnd = day => addDays(shiftMonth(day, 1), -1);
const timeLabel = row => `${row.start}–${row.end}`;
const capitalize = word => word ? word[0].toUpperCase() + word.slice(1) : '';
const overlaps = (left, right) => left.start < right.end && right.start < left.end;

let model, selectedDay, reportPeriod, toastTimer;
let view = 'agenda';
let scale = matchMedia('(max-width: 600px)').matches ? 'day' : 'week';
let filters = {};
let groupFilter = '';

let autenticado = false;
const pendentes = new Map();
let contador = 0;
if (integrado) {
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.tipo !== 'agenda:retorno') return;
    const entrada=pendentes.get(event.data.id);
    if (!entrada) return;
    pendentes.delete(event.data.id); clearTimeout(entrada.timer);
    if (event.data.erro) entrada.reject(new Error(event.data.erro));
    else entrada.resolve(event.data.resultado);
  });
}
function agendaLocal(acao, data) {
  if (!integrado) return AgendaLocal.executar(acao, data);
  return new Promise((resolve,reject)=>{
    const id=++contador;
    const timer=setTimeout(()=>{
      pendentes.delete(id); reject(new Error('Não foi possível acessar a agenda. Volte à página do visitante e tente novamente.'));
    },3000);
    pendentes.set(id,{resolve,reject,timer});
    parent.postMessage({tipo:'agenda:pedido',id,acao,data}, '*');
  });
}
const online=!!document.querySelector('meta[name=agenda-online]');
const chaveLocal='agenda-equipe-local';
function orientar(){
  $('#modo').textContent=online?'':localStorage.getItem(chaveLocal)?'Agenda local deste navegador.':'Primeiro acesso local: defina seu usuário e uma senha com pelo menos 8 caracteres.';
}
async function request(path,data={}) {
  if(online){
    const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const body=await res.json();
    if(!res.ok) throw Object.assign(new Error(body.erro),{status:res.status});
    autenticado=path!=='logout';
    return body;
  }
  if(path==='login'){
    if(!data.username.trim()||data.password.length<8)throw Error('Informe o usuário e uma senha de pelo menos 8 caracteres.');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([data.username.trim(),data.password])));
    const valor=Array.from(new Uint8Array(digest)).join('.');
    const anterior=localStorage.getItem(chaveLocal);
    if(anterior&&valor!==anterior)throw Error('Usuário ou senha incorretos.');
    if(!anterior)localStorage.setItem(chaveLocal,valor);
    autenticado=true;
    orientar();
    return;
  }
  if (!autenticado) throw Object.assign(new Error('Entre para acessar a agenda.'),{status:401});
  if (path === 'logout') { autenticado=false; return; }
  return await agendaLocal(path,data);
}

function showLogin(message = '') {
  model = null;
  selectedDay = null;
  reportPeriod = null;
  filters = {};
  groupFilter = '';
  view = 'agenda';
  if ($('#dialog').open) $('#dialog').close();
  $('#app').hidden = true;
  $('#loading').hidden = true;
  $('#login').hidden = false;
  $('#login-error').textContent = message;
  $('#login-error').hidden = !message;
}

async function update() {
  model = await request('state');
  selectedDay ||= model.today;
  reportPeriod ||= {from: monthStart(model.today), to: monthEnd(model.today)};
  $('#login').hidden = true;
  $('#loading').hidden = true;
  $('#app').hidden = false;
  $('#account-name').textContent = capitalize(model.user);
  $('#avatar').textContent = model.user[0].toUpperCase();
  render();
}

function notify(message, error = false) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.toggle('error', error);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
}

function action(command, text, {style = 'secondary', glyph = '', id, day, slot, disabled = false} = {}) {
  return `<button type="button" class="${style}" data-action="${command}" ${id ? `data-id="${id}"` : ''}
    ${day ? `data-day="${day}"` : ''} ${slot ? `data-slot="${slot}"` : ''} ${disabled ? 'disabled' : ''}>
    ${glyph ? icon(glyph) : ''}${text}</button>`;
}

function iconAction(command, glyph, label) {
  return `<button type="button" class="icon-button" data-action="${command}" title="${label}" aria-label="${label}">${icon(glyph)}</button>`;
}

function header(title, description, button = '') {
  return `<header class="page-head"><div><h1>${title}</h1><p>${description}</p></div>${button}</header>`;
}

function metric(glyph, value, label) {
  return `<article class="metric"><div class="metric-icon">${icon(glyph)}</div><div><strong>${value}</strong><small>${label}</small></div></article>`;
}

function badge(status) {
  return `<span class="badge ${status}">${statuses[status]}</span>`;
}

function stateForDay(day) {
  const visits = model.visits.filter(row => row.day === day && row.status !== 'cancelada');
  const blocks = model.blocks.filter(row => row.day === day);
  const slots = model.slots.filter(row => row.weekday === weekday(day));
  const entries = slots.map(slot => {
    const block = blocks.find(row => overlaps(row, slot));
    const remaining = AgendaLocal.restantes(model,day,slot);
    const past = day < model.today || (day === model.today && slot.start <= model.clock);
    return {...slot, remaining, kind: block ? 'blocked' : past ? 'past' : remaining ? 'free' : 'full', reason: block?.reason};
  }).filter(entry => entry.kind !== 'past' || !visits.some(v=>overlaps(v,entry)));
  entries.push(...visits.map(visit => ({...visit, kind: 'busy'})));
  entries.push(...blocks.filter(block => !slots.some(slot => overlaps(slot, block)))
    .map(block => ({...block, kind: 'blocked'})));
  return entries.sort((a, b) => a.start.localeCompare(b.start));
}

function slotCard(entry, day) {
  const time = timeLabel(entry);
  if (entry.kind === 'busy') {
    return action('visit-details', `<strong>${time}</strong><span>${esc(AgendaLocal.nomeVisita(entry))}</span><small>${AgendaLocal.vagas(entry.expected)} · ${statuses[entry.status]}</small>`,
      {style: 'slot busy', id: entry.id});
  }
  if(entry.kind==='full')return `<div class="slot blocked"><strong>${time}</strong><span>Esgotado</span><small>0 de ${entry.capacity} vagas</small></div>`;
  if (entry.kind === 'free') {
    return action('new-visit', `<strong>${time}</strong><span>${AgendaLocal.vagas(entry.remaining)} de ${entry.capacity}</span><small>${entry.remaining<=5?"Últimas vagas":"Disponível"}</small>`,
      {style: 'slot free', day, slot: entry.id});
  }
  return `<div class="slot ${entry.kind}"><strong>${time}</strong><span>${entry.kind === 'blocked' ? 'Bloqueado' : 'Horário passado'}</span>
    ${entry.reason ? `<small>${esc(entry.reason)}</small>` : ''}</div>`;
}

function dayColumn(day) {
  const entries = stateForDay(day);
  return `<section class="day-col ${day === model.today ? 'is-today' : ''}" aria-label="${fullDate(day)}">
    <div class="day-head"><small>${fmt(day, {weekday: scale === 'day' ? 'long' : 'short'})}</small><strong>${Number(day.slice(-2))}</strong></div>
    <div class="slot-stack">${entries.map(row => slotCard(row, day)).join('') || '<p class="off">Sem atendimento</p>'}</div></section>`;
}

function monthCell(day, month) {
  const entries = stateForDay(day);
  const stats = [['free', 'vagas'], ['busy', 'reservas'], ['blocked', 'bloqueados']]
    .map(([kind, label]) => ({kind, label, count: kind==="free"?entries.reduce((n,e)=>n+(e.kind==="free"?e.remaining:0),0):entries.filter(item => item.kind === kind).length}))
    .filter(item => item.count);
  const detail = stats.map(item => `${item.count} ${item.label}`).join(', ');
  return `<button type="button" class="month-day ${day.slice(0,7) !== month ? 'outside' : ''} ${day === model.today ? 'is-today' : ''}"
    data-action="pick-day" data-day="${day}" aria-label="${fullDate(day)}${detail ? ', ' + detail : ''}">
    <span class="day-number">${Number(day.slice(-2))}</span>
    ${stats.map(item => `<span class="month-stat"><i class="dot ${item.kind}"></i>${item.count} <span>${item.label}</span></span>`).join('')}</button>`;
}

function agenda() {
  const start = addDays(selectedDay, -weekday(selectedDay));
  let grid, title;
  if (scale === 'month') {
    const first = monthStart(selectedDay);
    const end = monthEnd(selectedDay);
    const startGrid = addDays(first, -weekday(first));
    const endGrid = addDays(end, 6 - weekday(end));
    const cells = [];
    for (let day = startGrid; day <= endGrid; day = addDays(day, 1)) {
      cells.push(monthCell(day, selectedDay.slice(0, 7)));
    }
    grid = weekdays.map(name => `<div class="weekday-name">${name.slice(0, 3)}</div>`).join('') + cells.join('');
    title = fmt(selectedDay, {month: 'long', year: 'numeric'});
  } else if (scale === 'week') {
    grid = Array.from({length: 7}, (_, index) => dayColumn(addDays(start, index))).join('');
    const end = addDays(start, 6);
    title = `${shortDate(start)} a ${shortDate(end)} de ${end.slice(0, 4)}`;
  } else {
    grid = dayColumn(selectedDay);
    title = fmt(selectedDay, {day: 'numeric', month: 'long', year: 'numeric'});
  }
  const todayEntries = stateForDay(model.today);
  const todayCount = kind => todayEntries.filter(row => row.kind === kind).length;
  const overview = model.visits.length ? `<div class="metrics">${metric('calendar', todayCount('busy'), 'Visitas de hoje')}
      ${metric('check', todayEntries.reduce((n,e)=>n+(e.kind==='free'?e.remaining:0),0), 'Vagas livres hoje')}${metric('lock', todayCount('blocked'), 'Horários bloqueados hoje')}</div>` :
    `<aside class="first-visit"><span class="metric-icon">${icon('calendar')}</span><div>
      <strong>Nenhuma visita agendada</strong><p>Clique em um horário disponível ou em <b>Agendar visita</b> para começar.</p>
    </div></aside>`;
  return header('Agenda de visitas', 'Consulte a disponibilidade e organize as próximas visitas.',
    action('new-visit', 'Agendar visita', {style: 'primary', glyph: 'plus'})) +
    overview + `
    <section class="panel" aria-label="Calendário de visitas">
      <div class="toolbar"><div class="date-tools">${iconAction('previous', 'left', 'Período anterior')}
        ${iconAction('next', 'right', 'Próximo período')}${action('today', 'Hoje')}<h2>${capitalize(title)}</h2></div>
      <div class="segment" aria-label="Exibição da agenda">${Object.entries({day: 'Dia', week: 'Semana', month: 'Mês'}).map(([key, label]) =>
        `<button type="button" data-action="scale" data-scale="${key}" aria-pressed="${key === scale}">${label}</button>`).join('')}</div></div>
      <div class="legend"><span><i class="dot free"></i>Disponível</span><span><i class="dot busy"></i>Reserva</span>
      <span><i class="dot blocked"></i>Bloqueado</span><span><i class="dot past"></i>Horário passado</span></div>
      <div class="calendar-scroll"><div class="calendar ${scale}">${grid}</div></div>
    </section>`;
}

function table(columns, rows, empty) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const labeled = rows.map(row => {
    let i = 0;
    return row.replace(/<td(?=[ >])/g, () => '<td data-label="' + esc(columns[i++]) + '"');
  });
  return `<div class="table-wrap"><table><thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join('')}</tr></thead>
    <tbody>${labeled.join('')}</tbody></table></div>`;
}

function visitTable(visits, report = false) {
  return table(['Visita', 'Data e horário', 'Situação', report ? 'Participantes efetivos' : 'Previsão', 'Ações'],
    visits.map(visit => `<tr><td><strong>${esc(AgendaLocal.nomeVisita(visit))}</strong><span class="muted">${AgendaLocal.tipoVisita(visit)} · ${visit.origin === 'publico' ? 'Visitante' : 'Equipe'}</span></td>
      <td class="date-cell">${fullDate(visit.day)}<span class="muted">${timeLabel(visit)}</span></td>
      <td>${badge(visit.status)}</td><td>${report ? visit.actual ?? '—' : visit.expected}</td>
      <td class="table-action">${action('visit-details', 'Detalhes', {style: 'text-button', id: visit.id})}</td></tr>`),
    'Nenhuma visita encontrada para os filtros informados.');
}

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const includes = (text, term) => normalize(text).includes(normalize(term.trim()));

function filteredVisits() {
  return model.visits.filter(visit =>
    (includes(AgendaLocal.nomeVisita(visit), filters.group || '') || includes(visit.code, filters.group || '')) && includes(visit.contact, filters.contact || '') &&
    (!filters.day || visit.day === filters.day) && (!filters.status || visit.status === filters.status));
}

function statusOptions(current) {
  return Object.entries(statuses).map(([key, label]) =>
    `<option value="${key}" ${current === key ? 'selected' : ''}>${label}</option>`).join('');
}

function visitsPage() {
  return header('Agendamentos', 'Encontre visitas e acompanhe a situação de cada grupo.',
    action('new-visit', 'Agendar visita', {style: 'primary', glyph: 'plus'})) +
    `<section class="panel"><form class="filters" data-filter="visits">
      <label>Visitante, grupo ou protocolo<input name="group" value="${esc(filters.group)}" placeholder="Buscar pelo nome"></label>
      <label>Responsável<input name="contact" value="${esc(filters.contact)}" placeholder="Buscar pelo nome"></label>
      <label>Data<input type="date" name="day" value="${esc(filters.day)}"></label>
      <label>Situação<select name="status"><option value="">Todas</option>${statusOptions(filters.status)}</select></label>
      ${action('clear-filters', 'Limpar filtros')}
    </form><div id="filter-results">${visitTable(filteredVisits())}</div></section>`;
}

function groupTable() {
  return table(['Grupo ou instituição', 'Responsável', 'Telefone', 'Ações'],
    model.groups.filter(row => includes(row.name, groupFilter) || includes(row.contact, groupFilter))
      .map(row => `<tr><td><strong>${esc(row.name)}</strong></td><td>${esc(row.contact)}</td><td>${esc(row.phone)}</td>
        <td class="table-action"><div class="table-buttons">${action('edit-group', 'Editar', {style: 'text-button', id: row.id})}
        ${action('remove-group', 'Apagar', {style: 'text-button is-danger', id: row.id})}</div></td></tr>`),
    'Nenhum grupo encontrado.');
}

function groupsPage() {
  if (!model.groups.length) {
    return header('Grupos', 'Cadastre instituições e contatos para reutilizar nas reservas.') +
      `<section class="panel empty group-empty"><h2>Nenhum grupo cadastrado</h2>
      <p>Cadastre um grupo agora ou informe os dados dele ao agendar uma visita.</p>
      ${action('new-group', 'Cadastrar grupo', {style: 'primary', glyph: 'plus'})}</section>`;
  }
  return header('Grupos', 'Cadastre instituições e contatos para reutilizar nas reservas.',
    action('new-group', 'Cadastrar grupo', {style: 'primary', glyph: 'plus'})) +
    `<section class="panel"><form class="filters" data-filter="groups"><label>Buscar grupo ou responsável
      <input name="group" placeholder="Digite um nome" value="${esc(groupFilter)}"></label>
    </form><div id="filter-results">${groupTable()}</div></section>`;
}

function settings() {
  const slots = table(['Dia da semana', 'Horário', 'Capacidade', 'Ações'],
    model.slots.map(row => `<tr><td>${weekdays[row.weekday]}</td><td class="date-cell">${timeLabel(row)}</td><td>${row.capacity}</td>
      <td class="table-action">${action('edit-slot', 'Editar', {style: 'text-button', id: row.id})}</td></tr>`),
    'Nenhum horário de atendimento cadastrado.');
  const blocks = table(['Data', 'Período', 'Motivo', 'Ações'],
    model.blocks.map(row => `<tr><td class="date-cell">${fullDate(row.day)}</td><td>${timeLabel(row)}</td><td>${esc(row.reason)}</td>
      <td class="table-action">${action('unblock', 'Desbloquear', {style: 'text-button', id: row.id})}</td></tr>`),
    'Nenhum período bloqueado.');
  return header('Horários de atendimento', 'Defina a grade semanal, a capacidade e os bloqueios da agenda.') +
    `<div class="stack"><section class="panel"><div class="panel-title"><h2>Grade semanal</h2>
      ${action('new-slot', 'Novo horário', {style: 'primary', glyph: 'plus'})}</div>${slots}</section>
      <section class="panel"><div class="panel-title"><h2>Períodos bloqueados</h2>
      ${action('new-block', 'Bloquear período', {glyph: 'lock'})}</div>${blocks}</section></div>`;
}

function reportResults() {
  const {from, to} = reportPeriod;
  if (!from || !to || from > to) return '<p class="empty">Informe um período válido com início e término.</p>';
  const visits = model.visits.filter(visit => visit.day >= from && visit.day <= to);
  const count = status => visits.filter(visit => visit.status === status).length;
  const actual = visits.reduce((sum, visit) => sum + (visit.status === 'realizada' ? visit.actual : 0), 0);
  return `<div class="metrics report">${metric('calendar', count('agendada'), 'Agendadas')}
    ${metric('check', count('realizada'), 'Realizadas')}${metric('close', count('cancelada'), 'Canceladas')}
    ${metric('clock', count('ausente'), 'Não compareceram')}${metric('users', actual, 'Participantes efetivos')}</div>
    <section class="panel">${visitTable(visits, true)}</section>`;
}

function report() {
  return header('Relatório de visitas', 'Consulte visitas e participantes pela data de atendimento.') +
    `<div class="stack"><section class="panel"><form class="filters" data-filter="report">
      <label>Início<input type="date" name="from" value="${esc(reportPeriod.from)}"></label>
      <label>Término<input type="date" name="to" value="${esc(reportPeriod.to)}"></label>
    </form></section><div id="filter-results">${reportResults()}</div></div>`;
}

function render() {
  const page = {agenda, visits: visitsPage, groups: groupsPage, settings, report}[view];
  $('#content').innerHTML = page();
  document.querySelectorAll('#nav button').forEach(button => {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function field(label, name, value = '', {type = 'text', required = true, max = 160, extra = ''} = {}) {
  return `<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" maxlength="${max}" ${required ? 'required' : ''} ${extra}></label>`;
}

function notesField(notes = '') {
  return `<label>Observações<textarea name="notes" maxlength="1000" placeholder="Informações para a equipe">${esc(notes)}</textarea></label>`;
}

function modal(title, body) {
  const dialog = $('#dialog');
  dialog.innerHTML = `<header class="dialog-head"><h2 id="dialog-title">${title}</h2>
    ${iconAction('close-dialog', 'close', 'Fechar')}</header><div class="dialog-body">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  else (dialog.querySelector('input,select,textarea') || dialog.querySelector('button')).focus();
}

function formModal(title, endpoint, body, submit, message, dangerous = false, recordId) {
  modal(title, `<form class="form-stack" data-endpoint="${endpoint}" data-message="${esc(message)}">
    ${recordId ? `<input type="hidden" name="id" value="${recordId}">` : ''}${body}
    <p class="form-error" role="alert" hidden></p><div class="dialog-actions">
    ${action('close-dialog', 'Voltar')}<button class="${dangerous ? 'danger' : 'primary'}" type="submit">${submit}</button></div></form>`);
}

function groupInputs(group) {
  return `${field('Nome do grupo ou instituição', 'name', group?.name)}
    <div class="form-grid">${field('Responsável', 'contact', group?.contact)}
    ${field('Telefone', 'phone', group?.phone, {type: 'tel', max: 35, extra: 'placeholder="(88) 99999-9999"'})}</div>`;
}

function groupForm(group) {
  formModal(group ? 'Editar grupo' : 'Cadastrar grupo', 'group', groupInputs(group),
    'Salvar grupo', 'Grupo salvo.', false, group?.id);
}

function slotForm(slot) {
  const days = weekdays.map((label, index) =>
    `<option value="${index}" ${slot?.weekday === index ? 'selected' : ''}>${label}</option>`).join('');
  formModal(slot ? 'Editar horário' : 'Novo horário', 'slot',
    `<label>Dia da semana<select name="weekday">${days}</select></label><div class="form-grid">
    ${field('Início', 'start', slot?.start, {type: 'time'})}${field('Término', 'end', slot?.end, {type: 'time'})}</div>
    ${field('Capacidade máxima', 'capacity', slot?.capacity, {type: 'number', extra: 'min="1" max="100000" step="1"'})}`,
    'Salvar horário', 'Horário salvo.', false, slot?.id);
}

function blockForm() {
  formModal('Bloquear período', 'block',
    `${field('Data', 'day', selectedDay, {type: 'date'})}<div class="form-grid">
    ${field('Início', 'start', '', {type: 'time'})}${field('Término', 'end', '', {type: 'time'})}</div>
    ${field('Motivo', 'reason', '', {max: 300})}`,
    'Confirmar bloqueio', 'Período bloqueado.');
}

function scheduleOptions(day, expected, ignore) {
  const original=model.visits.find(v=>v.id===ignore);
  return model.slots.filter(slot=>day>=model.today && slot.weekday===weekday(day) &&
    (day!==model.today || slot.start>model.clock) &&
    !(original?.day===day && original.slot_id===slot.id) &&
    !model.blocks.some(row=>row.day===day && overlaps(slot,row)))
    .map(slot=>({...slot,remaining:AgendaLocal.restantes(model,day,slot,ignore)}))
    .filter(slot=>slot.remaining>=expected && slot.remaining>0);
}

function updateBooking(form, preferred) {
  const day = form.elements.day.value;
  const select = form.elements.slot_id;
  const tipo=form.elements.visit_type?.value;
  const expected = tipo==='individual'?1:Number(form.elements.expected?.value || form.dataset.expected || AgendaLocal.minimo(tipo));
  const focusedValue = preferred || Number(select.value);
  const slots = day ? scheduleOptions(day, expected, Number(form.elements.id?.value)) : [];
  const chosen = slots.some(slot => slot.id === focusedValue) ? focusedValue : slots.length === 1 ? slots[0].id : null;
  select.innerHTML = `<option value="">${slots.length ? 'Escolha um horário' : 'Sem horários disponíveis'}</option>` +
    slots.map(slot => `<option value="${slot.id}" ${slot.id === chosen ? 'selected' : ''}>
      ${timeLabel(slot)} · ${AgendaLocal.vagas(slot.remaining)} de ${slot.capacity}</option>`).join('');
  select.disabled = !slots.length;
  $('[type="submit"]', form).disabled = !slots.length;
  $('.availability', form).hidden = Boolean(slots.length);
}

function bookingForm(day = selectedDay, slotId, visit) {
  if (!visit && !model.slots.length) {
    modal('Agendar visita', `<div class="form-stack"><p>Cadastre um horário de atendimento na grade semanal para começar.</p>
      <div class="dialog-actions">${action('go-settings', 'Configurar horários', {style: 'primary'})}</div></div>`);
    return;
  }
  const groupOptions = model.groups.map(group =>
    `<option value="${group.id}">${esc(group.name)} · ${esc(group.contact)}</option>`).join('');
  const groupPicker = groupOptions ? `<label id="escolher-grupo">Grupo cadastrado<select name="group_id">
    <option value="novo">Preencher os dados da visita</option>${groupOptions}</select></label>` : '';
  const tipos=Object.entries(AgendaLocal.tipos).map(([tipo,label])=>`<option value="${tipo}">${label}</option>`).join('');
  const group = visit ? `<p class="notice">${esc(AgendaLocal.nomeVisita(visit))} · ${AgendaLocal.tipoVisita(visit)} · ${visit.expected} visitante(s)</p>` :
    `<label>Tipo de visita<select name="visit_type">${tipos}</select></label>${groupPicker}
    <fieldset class="group-fields"><legend>Contato da visita</legend><div class="form-stack">
    <label id="agendamento-nome"><span>Nome do grupo</span><input name="name" maxlength="160"></label>
    <div class="form-grid"><label><span id="agendamento-contato">Nome do visitante</span><input name="contact" maxlength="160" required></label>
    ${field('Telefone com DDD','phone','',{type:'tel',max:35})}</div>
    </div></fieldset>`;
  day = day < model.today ? model.today : day;
  if (!visit && !slotId) {
    day = Array.from({length: 14}, (_, index) => addDays(day, index))
      .find(candidate => scheduleOptions(candidate, 1).length) || day;
  }
  const count = visit ? '' : `<label id="agendamento-quantidade">Visitantes previstos<input name="expected" type="number" min="1" max="100000" step="1" required></label>`;
  formModal(visit ? 'Reagendar visita' : 'Agendar visita', visit ? 'move' : 'create', `${group}<div class="form-grid">
    ${count}${field('Data', 'day', day, {type: 'date', extra: `min="${model.today}"`})}
    <label>Horário<select name="slot_id" required></select></label></div>
    <p class="availability notice" hidden>Confira outra data ou ajuste a quantidade prevista de visitantes.</p>
    ${visit ? '' : `<details class="booking-notes"><summary>Adicionar observações</summary>${notesField()}</details>`}`, visit ? 'Confirmar reagendamento' : 'Salvar agendamento',
    visit ? 'Visita reagendada.' : 'Visita agendada.', false, visit?.id);
  const form = $('#dialog form');
  if (visit) form.dataset.expected = visit.expected;
  else ajustarTipo(form);
  updateBooking(form, slotId);
}

function ajustarTipo(form) {
  const campos=form.elements, tipo=campos.visit_type.value, individual=tipo==='individual';
  const seletor=campos.group_id;
  if (seletor) $('#escolher-grupo',form).hidden=seletor.disabled=individual;
  const existente=!individual&&seletor&&seletor.value!=='novo';
  const caixa=$('.group-fields',form);
  caixa.hidden=caixa.disabled=Boolean(existente);
  $('#agendamento-nome',form).hidden=campos.name.disabled=individual;
  campos.name.required=tipo==='instituicao';
  $('#agendamento-nome span',form).textContent=tipo==='instituicao'?'Nome da instituição':tipo==='familia'?'Nome da família (opcional)':'Nome do grupo (opcional)';
  $('#agendamento-contato',form).textContent=individual?'Nome do visitante':'Nome do responsável';
  $('#agendamento-quantidade',form).hidden=campos.expected.disabled=individual;
  campos.expected.min=AgendaLocal.minimo(tipo);
}

function visitInfo(visit, receipt = false) {
  const entries = [
    ['Código da reserva', visit.code], ['Tipo de visita', AgendaLocal.tipoVisita(visit)],
    ...(visit.group_name ? [['Grupo ou instituição',visit.group_name]] : []),
    [visit.visit_type==='individual'?'Visitante':'Responsável', visit.contact], ['Data', fullDate(visit.day)], ['Horário', timeLabel(visit)],
    ['Visitantes previstos', visit.expected]
  ];
  if (!receipt) {
    entries.push(['Telefone', visit.phone], ['Origem', visit.origin === 'publico' ? 'Área do visitante' : 'Área da equipe']);
    const ultima = visit.moves?.at(-1);
    if (ultima) entries.push(['Horário anterior', fullDate(ultima.day) + ' · ' + timeLabel(ultima), true]);
    if (visit.actual !== null) entries.push(['Participantes efetivos', visit.actual]);
    if (visit.notes) entries.push(['Observações', visit.notes, true]);
    if (visit.reason) entries.push(['Motivo do cancelamento', visit.reason, true]);
  }
  return `<dl class="details">${entries.map(([label, value, wide]) =>
    `<div ${wide ? 'class="wide"' : ''}><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}

function visitDetails(visit) {
  const id = visit.id;
  const ended = visit.day < model.today || (visit.day === model.today && visit.end <= model.clock);
  modal('Detalhes da visita', `<div class="form-stack"><div>${badge(visit.status)}</div>${visitInfo(visit)}
    <div class="dialog-actions">
      ${visit.status !== 'cancelada' ? action('receipt', 'Comprovante', {id, glyph: 'print'}) : ''}
      ${visit.status === 'agendada' ? [
        action('edit-visit', 'Editar dados', {id}), action('move-visit', 'Reagendar', {id}),
        action('finish-visit', 'Registrar resultado', {id, style: 'primary', disabled: !ended}),
        action('cancel-visit', 'Cancelar visita', {id, style: 'text-button is-danger'})
      ].join('') : ''}
    </div></div>`);
}

function finishForm(visit) {
  formModal('Registrar resultado', 'finish', `<label>Situação<select name="status" required>
    <option value="realizada">Realizada</option><option value="ausente">Não compareceu</option></select></label>
    <div id="actual-field">${field('Participantes efetivos', 'actual', '', {type: 'number', extra: `min="1" max="${visit.capacity}" step="1"`})}</div>`,
    'Salvar resultado', 'Resultado registrado.', false, visit.id);
}

function printReceipt(visit) {
  $('#print-area').innerHTML = `<h1>Comprovante de agendamento</h1><p>Agenda Visitas · ${statuses[visit.status]}</p>${visitInfo(visit, true)}`;
  document.body.classList.add('printing');
  window.print();
  document.body.classList.remove('printing');
}

const actions = {
  previous: () => moveCalendar(-1),
  next: () => moveCalendar(1),
  today: () => { selectedDay = model.today; render(); },
  scale: button => { scale = button.dataset.scale; render(); },
  'pick-day': button => { scale = 'day'; selectedDay = button.dataset.day; render(); },
  'new-visit': button => bookingForm(button.dataset.day || selectedDay, Number(button.dataset.slot)),
  'new-group': () => groupForm(),
  'edit-group': button => groupForm(model.groups.find(row => row.id === Number(button.dataset.id))),
  'remove-group': button => {
    const group = model.groups.find(row => row.id === Number(button.dataset.id));
    formModal('Apagar grupo', 'removegroup',
      `<p>Apagar <strong>${esc(group.name)}</strong> da lista de grupos? As visitas já registradas continuam na agenda e no histórico.</p>`,
      'Confirmar exclusão', 'Grupo apagado.', true, group.id);
  },
  'new-slot': () => slotForm(),
  'edit-slot': button => slotForm(model.slots.find(row => row.id === Number(button.dataset.id))),
  'new-block': blockForm,
  unblock: button => {
    const block = model.blocks.find(row => row.id === Number(button.dataset.id));
    formModal('Desbloquear período', 'unblock',
      `<p>Disponibilizar ${timeLabel(block)} em ${fullDate(block.day)} conforme a grade?</p>`,
      'Desbloquear período', 'Período desbloqueado.', false, block.id);
  },
  'visit-details': (_, visit) => visitDetails(visit),
  'edit-visit': (_, visit) => formModal('Editar dados da visita', 'edit',
    field('Responsável', 'contact', visit.contact) + field('Telefone', 'phone', visit.phone, {type: 'tel', max: 35}) +
    notesField(visit.notes), 'Salvar alterações', 'Dados atualizados.', false, visit.id),
  'move-visit': (_, visit) => bookingForm(visit.day, undefined, visit),
  'cancel-visit': (_, visit) => formModal('Cancelar visita', 'cancel',
    `<p>A visita de <strong>${esc(AgendaLocal.nomeVisita(visit))}</strong> será cancelada e o horário voltará à agenda. O motivo ficará no histórico.</p>
    ${field('Motivo do cancelamento', 'reason', '', {max: 300})}`, 'Confirmar cancelamento', 'Visita cancelada.', true, visit.id),
  'finish-visit': (_, visit) => finishForm(visit),
  receipt: (_, visit) => printReceipt(visit),
  'go-settings': () => { $('#dialog').close(); view = 'settings'; render(); $('#content').focus(); },
  'close-dialog': () => $('#dialog').close(),
  'clear-filters': () => { filters = {}; render(); $('[name="group"]').focus(); }
};

function moveCalendar(direction) {
  selectedDay = scale === 'month' ? shiftMonth(selectedDay, direction) :
    addDays(selectedDay, direction * (scale === 'week' ? 7 : 1));
  render();
  $(`[data-action="${direction < 0 ? 'previous' : 'next'}"]`).focus();
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || !model) return;
  const visit = model.visits.find(item => item.id === Number(button.dataset.id));
  actions[button.dataset.action]?.(button, visit);
});

$('#nav').addEventListener('click', async event => {
  const button = event.target.closest('button[data-view]');
  if (!button) return;
  view = button.dataset.view;
  try {
    await update();
    $('#content').focus();
  } catch (err) {
    if (err.status === 401) showLogin(err.message);
    else notify('Falha ao atualizar a agenda.', true);
  }
});

document.addEventListener('input', event => {
  const form = event.target.form;
  if (!form) return;
  if (form.dataset.filter) {
    const data = Object.fromEntries(new FormData(form));
    const results = $('#filter-results');
    if (form.dataset.filter === 'visits') {
      filters = data;
      results.innerHTML = visitTable(filteredVisits());
    } else if (form.dataset.filter === 'groups') {
      groupFilter = data.group;
      results.innerHTML = groupTable();
    } else {
      reportPeriod = data;
      results.innerHTML = reportResults();
    }
  }
  if (['create', 'move'].includes(form.dataset.endpoint) && ['day', 'expected'].includes(event.target.name)) {
    updateBooking(form);
  }
  if (form.dataset.endpoint === 'create' && ['group_id','visit_type'].includes(event.target.name)) {
    ajustarTipo(form);
    updateBooking(form);
  }
  if (form.dataset.endpoint === 'finish' && event.target.name === 'status') {
    const absent = event.target.value === 'ausente';
    $('#actual-field').hidden = absent;
    form.elements.actual.disabled = absent;
  }
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.dataset.filter) {
    event.preventDefault();
    return;
  }
  if (!form.dataset.endpoint) return;
  event.preventDefault();
  const button = $('[type="submit"]', form);
  const error = $('.form-error', form);
  const data = Object.fromEntries(new FormData(form));
  if (data.group_id === 'novo') delete data.group_id;
  ['id', 'group_id', 'slot_id', 'expected', 'weekday', 'capacity', 'actual'].forEach(key => {
    if (key in data) data[key] = Number(data[key]);
  });
  button.disabled = true;
  error.hidden = true;
  try {
    await request(form.dataset.endpoint, data);
  } catch (err) {
    if (err.status === 401) showLogin(err.message);
    else {
      error.textContent = err.message || 'A operação falhou. Tente novamente.';
      error.hidden = false;
      button.disabled = false;
    }
    return;
  }
  if (['create', 'move'].includes(form.dataset.endpoint)) selectedDay = data.day;
  $('#dialog').close();
  try {
    await update();
    notify(form.dataset.message);
  } catch (err) {
    if (err.status === 401) showLogin(err.message);
    else notify('Registro salvo. Recarregue para consultar a versão atualizada.', true);
  }
});

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const buttons = Array.from(form.querySelectorAll('button'));
  buttons.forEach(button => { button.disabled = true; });
  $('#login-error').hidden = true;
  try {
    await request('login', Object.fromEntries(new FormData(form)));
    form.reset();
    await update();
    $('#content').focus();
  } catch (err) {
    $('#login-error').textContent = err.message || 'Falha ao entrar.';
    $('#login-error').hidden = false;
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
});

$('#logout').addEventListener('click', async () => {
  try {
    await request('logout', {});
    showLogin();
    $('#login-form input').focus();
  } catch (err) {
    if (err.status === 401) showLogin();
    else notify('Falha ao sair. Tente novamente.', true);
  }
});

document.querySelectorAll('[data-publico]').forEach(link => link.addEventListener('click', event => {
  if (integrado) { event.preventDefault(); parent.postMessage({tipo:'agenda:voltar'},'*'); }
}));
document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
window.addEventListener('storage', event => {
  if (event.key === AgendaLocal.chave && autenticado && !$('#dialog').open) update().catch(error => notify(error.message,true));
});
orientar();
if(online)setInterval(()=>{
  if(autenticado&&view==='agenda'&&!document.hidden&&!$('#dialog').open){
    const anterior=model;
    request('state').then(next=>{
      if(model===anterior&&view==='agenda'&&!$('#dialog').open&&JSON.stringify(next)!==JSON.stringify(model)){
        model=next;render();
      }
    }).catch(err=>{if(err.status===401)showLogin();});
  }
},20000);
window.addEventListener('focus',()=>{
  if(online&&autenticado&&!$('#dialog').open&&!document.querySelector('#content input:focus'))
    update().catch(err=>err.status===401?showLogin():notify(err.message,true));
});
update().catch(err => {
  showLogin(err.status === 401 ? '' : err.message);
});

})();
