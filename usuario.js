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

// Interface pública. O painel fica em outro documento com seus próprios CSS e JavaScript.
const $ = id => document.getElementById(id);
const utc = dia => new Date(dia+'T12:00:00Z');
function avancar(dia,n) { const d=utc(dia); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }
function mudarMes(dia,n) { const d=utc(dia.slice(0,7)+'-01'); d.setUTCMonth(d.getUTCMonth()+n); return d.toISOString().slice(0,10); }
const ptDia=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'});
const ptMes=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',month:'long',year:'numeric'});
const ptData=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',dateStyle:'short'});
const faixa=h=>h.start+' – '+h.end;
const online=!!document.querySelector('meta[name=agenda-online]');
const disponibilidade=new Map();
const consulta=dia=>online ? disponibilidade.get(dia)||[] : AgendaLocal.executar('disponiveis',{day:dia});
async function enviar(acao,dados) {
  const resposta=await fetch('/api/'+acao,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)});
  const resultado=await resposta.json();
  if(!resposta.ok) throw Error(resultado.erro||'Não foi possível consultar a agenda.');
  return resultado;
}
let versao=0;
async function carregar(primeiro=false){
  if(!online)return;
  const id=++versao;
  const aviso=$('aviso');
  if(!disponibilidade.has(dia)){
    aviso.hidden=false;aviso.textContent='Consultando horários…';
    $('continuar').disabled=true;
  }
  try{
    const datas=await enviar('mes',{mes});
    if(id!==versao)return;
    for(const [data,livres] of Object.entries(datas))disponibilidade.set(data,livres);
    if(primeiro&&!horario&&etapa===1){
      dia=Object.keys(datas).find(d=>datas[d].some(h=>h.remaining>0))||dia;
      mes=dia.slice(0,7)+'-01';
    }
    aviso.hidden=true;
    if(etapa===1){montarCalendario();atualizarOpcoes();}
  }catch{
    if(id!==versao)return;
    aviso.hidden=false;aviso.textContent='Não foi possível atualizar os horários. ';
    aviso.append(botao('Tentar novamente','secondary',()=>carregar()));
    $('continuar').disabled=true;
  }
}
let dia=AgendaLocal.agora().today, mes, horario=null, comprovante=null, etapa=1;
function node(tag,texto,classe) {
  const el=document.createElement(tag);
  if(texto!==undefined) el.textContent=texto;
  if(classe) el.className=classe;
  return el;
}
function icone(nome) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), u=document.createElementNS(ns,'use');
  svg.setAttribute('class','icon'); svg.setAttribute('aria-hidden','true');u.setAttribute('href','#'+nome);svg.append(u);return svg;
}
function botao(texto,classe,acao) {
  const b=node('button',texto,classe);b.type='button';b.addEventListener('click',acao);return b;
}
try {
  for(let n=0;n<14;n++) {
    const candidato=avancar(dia,n);
    if(consulta(candidato).some(h=>h.remaining>0)) { dia=candidato; break; }
  }
} catch {}
mes=dia.slice(0,7)+'-01';
function selecionar(h) {
  horario=h||null;
  for(const b of $('horarios').querySelectorAll('button')) b.setAttribute('aria-pressed',String(h?.id===Number(b.dataset.id)));
  $('continuar').disabled=!h;
}
function atualizarOpcoes() {
  const lista=$('horarios');
  lista.replaceChildren(); $('data-legivel').textContent=ptDia.format(utc(dia));
  try {
    const livres=consulta(dia), anterior=livres.find(h=>h.id===horario?.id&&h.remaining>0);
    if(!livres.length) lista.append(node('p','Não há horários livres nesta data. Escolha outro dia no calendário.','empty'));
    for(const h of livres) {
      const b=botao('','slot',()=>selecionar(h)); b.dataset.id=h.id;
      const n=h.remaining;
      b.disabled=!(n>0);
      b.classList.add(!n?'lotado':n<=5?'ultimas':'disponivel');
      const label=!n?'Esgotado':n===1?'Última vaga':(n<=5?'Últimas ':'')+AgendaLocal.vagas(n);
      const t=node('span'); t.append(node('strong',faixa(h)),node('small',label));
      b.append(icone('clock'),t); lista.append(b);
    }
    selecionar(anterior);
  } catch(e) { lista.append(node('p',e.message,'empty')); selecionar(); }
}
function montarCalendario() {
  const cal=$('calendario'), hoje=AgendaLocal.agora().today;
  $('mes').textContent=ptMes.format(utc(mes));
  $('anterior').disabled=mes<=hoje.slice(0,7)+'-01';
  cal.replaceChildren();
  for(const nome of ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']) cal.append(node('span',nome,'weekday'));
  const inicio=avancar(mes,-((utc(mes).getUTCDay()+6)%7));
  const fim=mudarMes(mes,1);
  for(let d=inicio; d<fim||((utc(d).getUTCDay()+6)%7)!==0; d=avancar(d,1)) {
    const atual=d, outro=d<mes||d>=fim;
    let quantos=0;
    try { if(!outro&&d>=hoje) quantos=consulta(d).filter(h=>h.remaining>0).length; } catch {}
    const b=botao('','day'+(outro?' outside':''),()=>{
      dia=atual; horario=null; montarCalendario(); atualizarOpcoes();
      cal.querySelector('[aria-pressed="true"]')?.focus();
    });
    b.disabled=outro||d<hoje;
    b.setAttribute('aria-pressed',String(d===dia&&!outro));
    b.setAttribute('aria-label',ptDia.format(utc(d))+', '+(quantos?quantos+' horário(s) livre(s)':'sem horários livres'));
    b.append(node('strong',d.slice(-2)),node('i',undefined,quantos?'':'sem-vaga')); cal.append(b);
  }
}
function trocaMes(n) {
  const novo=mudarMes(mes,n), hoje=AgendaLocal.agora().today;
  if(novo<hoje.slice(0,7)+'-01') return;
  mes=novo; dia=mes<hoje?hoje:mes; horario=null; montarCalendario(); atualizarOpcoes(); carregar();
}
function passo(n) {
  etapa=n;
  for(let i=1;i<=3;i++) $('passo-'+i).hidden=i!==n;
  document.querySelectorAll('[data-passo]').forEach(e=>{
    const i=Number(e.dataset.passo);
    if(i===n) e.setAttribute('aria-current','step');else e.removeAttribute('aria-current');
    e.classList.toggle('feito',i<n);e.firstElementChild.textContent=i<n?'✓':String(i);
  });
  $(['passo-titulo','dados-titulo','confirma-titulo'][n-1]).focus({preventScroll:true});
  $('agenda').scrollIntoView({block:'start'});
}
function erro(texto='') { $('erro').textContent=texto; $('erro').hidden=!texto; }
function recibo(v) {
  const card=node('div',undefined,'receipt'), top=node('header','PROTOCOLO'), dl=node('dl');
  top.append(node('strong',v.code)); card.append(top,dl);
  const nome=v.group_name?[['Grupo ou instituição',v.group_name]]:[];
  for(const [rotulo,valor] of [['Tipo de visita',AgendaLocal.tipoVisita(v)],...nome,[v.visit_type==='individual'?'Visitante':'Responsável',v.contact],['Data',ptData.format(utc(v.day))],['Horário',faixa(v)],['Visitantes previstos',v.expected]]) {
    const linha=node('div');linha.append(node('dt',rotulo),node('dd',valor)); dl.append(linha);
  }
  return card;
}
$('anterior').onclick=()=>trocaMes(-1);
$('seguinte').onclick=()=>trocaMes(1);
$('continuar').onclick=()=>{
  if(!horario) return;
  $('resumo').textContent=ptData.format(utc(dia))+' · '+faixa(horario)+' · '+AgendaLocal.vagas(horario.remaining)+' de '+horario.capacity;
  const campos=$('reserva').elements;
  campos.expected.max=horario.remaining;
  for(const opt of campos.visit_type.options)opt.disabled=AgendaLocal.minimo(opt.value)>horario.remaining;
  if(campos.visit_type.selectedOptions[0]?.disabled)campos.visit_type.value='individual';
  ajustarFormulario();
  erro(); passo(2);
};
$('voltar').onclick=()=>{ montarCalendario(); atualizarOpcoes(); passo(1); carregar(); };
function ajustarFormulario() {
  const f=$('reserva').elements, tipo=f.visit_type.value, individual=tipo==='individual';
  $('rotulo-nome').hidden=f.name.disabled=individual;
  f.name.required=tipo==='instituicao';
  $('nome-visita-texto').textContent=tipo==='instituicao'?'Nome da instituição':tipo==='familia'?'Nome da família (opcional)':'Nome do grupo (opcional)';
  $('nome-contato-texto').textContent=individual?'Seu nome':'Nome do responsável';
  $('rotulo-quantidade').hidden=f.expected.disabled=individual;
  f.expected.min=AgendaLocal.minimo(tipo);
}
$('reserva').elements.visit_type.onchange=()=>{erro();ajustarFormulario();};
ajustarFormulario();
$('reserva').onsubmit=async e=>{
  e.preventDefault(); erro();
  if(!horario) { erro('Selecione um horário para continuar.'); return; }
  const form=e.currentTarget;
  const confirmar=form.querySelector('[type=submit]');
  if(confirmar.disabled)return;
  confirmar.disabled=true;
  const dados=Object.fromEntries(new FormData(form));
  try {
    const pedido={...dados,day:dia,slot_id:horario.id,expected:Number(dados.expected)};
    comprovante=online?await enviar('reservar',pedido):AgendaLocal.executar('reservar',pedido);
    if(online){
      versao++;
      disponibilidade.set(dia,consulta(dia).map(h=>h.id===pedido.slot_id?{...h,remaining:comprovante.remaining}:h));
    }
    $('comprovante').replaceChildren(recibo(comprovante));
    form.reset(); ajustarFormulario(); passo(3);
  } catch(e) { erro(e.message); } finally { confirmar.disabled=false; }
};
$('copiar').onclick=async () => {
  if (!comprovante) return;
  try {
    await navigator.clipboard.writeText(comprovante.code);
    $('copiar').textContent='Protocolo copiado';
    setTimeout(()=>{ $('copiar').textContent='Copiar protocolo'; },2000);
  } catch {
    window.prompt('Selecione e copie o protocolo:',comprovante.code);
  }
};
$('nova').onclick=()=>{ horario=null; comprovante=null; montarCalendario(); atualizarOpcoes(); passo(1); carregar(); };
$('imprimir').onclick=()=>{
  if(!comprovante) return;
  $('impressao').replaceChildren(node('h1','Jardim Zoobotânico da Caatinga · Comprovante'),recibo(comprovante));
  window.print();
};

// No Windows/Chrome, abrir os arquivos diretamente não garante que páginas
// file diferentes compartilhem localStorage. O documento público guarda os dados
// das duas áreas e atende somente aos pedidos do painel que ele próprio abriu.
const quadro=$('painel-equipe');
const local=location.protocol==='file:';
const permitido=new Set(['state','group','removegroup','slot','block','unblock','create','edit','move','cancel','finish']);
function atualizarArea() {
  const equipe=local&&location.hash==='#equipe';
  $('area-publica').hidden=equipe; quadro.hidden=!equipe;
  document.title=equipe?'Área da equipe · Agenda Visitas':'Agendar visita · Jardim Zoobotânico da Caatinga';
  if(equipe&&!quadro.getAttribute('src')) quadro.src='profissional.html?integrado=1';
  if(!equipe) {
    if(quadro.getAttribute('src')) quadro.removeAttribute('src');
    if(etapa===1) { montarCalendario(); atualizarOpcoes(); }
  }
}
if(local) {
  $('ir-equipe').href='#equipe';
  window.addEventListener('hashchange',atualizarArea);
  window.addEventListener('message',e=>{
    if(quadro.hidden||e.source!==quadro.contentWindow||!e.data) return;
    if (e.data.tipo==='agenda:voltar') { location.hash=''; return; }
    const {tipo,id,acao,data}=e.data;
    if(tipo!=='agenda:pedido'||!Number.isSafeInteger(id)||!permitido.has(acao)) return;
    const retorno={tipo:'agenda:retorno',id};
    try { retorno.resultado=AgendaLocal.executar(acao,data); }
    catch(err) { retorno.erro=err.message; }
    e.source.postMessage(retorno,'*');
  });
}
window.addEventListener('storage',e=>{
  if(e.key===AgendaLocal.chave&&etapa===1&&!$('area-publica').hidden) { montarCalendario(); atualizarOpcoes(); }
});
atualizarArea();

if(online){
  carregar(true);
  const sincronizar=()=>{if(!document.hidden&&etapa===1)carregar();};
  window.addEventListener('focus',sincronizar);
  setInterval(sincronizar,20000);
}else{
  document.querySelector('#reserva .demo').textContent='Agenda local. As reservas ficam somente neste navegador.';
}
