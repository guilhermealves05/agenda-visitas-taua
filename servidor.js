// API da agenda compartilhada. O empacotador inclui as páginas e as regras locais.
function json(body,status=200,headers={}){
  return Response.json(body??{}, {status,headers:{'Cache-Control':'no-store',...headers}});
}
async function hash(text){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function atender(request,env){
  const url=new URL(request.url);
  const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(Object.hasOwn(arquivos,path)){
    const content=arquivos[path];
    return new Response(content,{headers:{
      'Content-Type':({'html':'text/html','js':'text/javascript','css':'text/css'})[path.split('.').pop()]+';charset=utf-8',
      'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'"
    }});
  }
  if(!path.startsWith('api/'))return new Response('Não encontrado',{status:404});
  if(request.method!=='POST'||request.headers.get('Content-Type')!=='application/json'||request.headers.get('Sec-Fetch-Site')==='cross-site')
    return json({erro:'Requisição inválida.'},403);
  const raw=await request.text();
  if(raw.length>12000)return json({erro:'Dados muito extensos.'},413);
  let dados;
  try{dados=JSON.parse(raw)}catch{return json({erro:'Formato inválido.'},400)}
  if(!dados||typeof dados!=='object'||Array.isArray(dados))return json({erro:'Dados inválidos.'},400);
  const acao=path.slice(4);
  const db=env.DB;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS agenda (id INTEGER PRIMARY KEY, versao INTEGER NOT NULL, dados TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS sessoes (token TEXT PRIMARY KEY, validade INTEGER NOT NULL)')
  ]);
  await db.prepare('INSERT OR IGNORE INTO agenda(id,versao) VALUES(1,0)').run();
  const cookie='__Host-equipe';
  const token=(request.headers.get('Cookie')||'').split('; ').find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
  const cabecalho=(valor,tempo)=>({'Set-Cookie':cookie+'='+valor+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+tempo});
  if(acao==='login'){
    if(!env.EQUIPE_HASH||dados.username!=='funcionario'||typeof dados.password!=='string'||await hash(dados.password)!==env.EQUIPE_HASH)
      return json({erro:'Usuário ou senha incorretos.'},401);
    const novo=crypto.randomUUID()+crypto.randomUUID();
    await db.batch([db.prepare('DELETE FROM sessoes WHERE validade<=?').bind(Date.now()),
      db.prepare('INSERT INTO sessoes VALUES(?,?)').bind(await hash(novo),Date.now()+28800000)]);
    return json({},200,cabecalho(novo,28800));
  }
  if(acao==='logout'){
    if(token)await db.prepare('DELETE FROM sessoes WHERE token=?').bind(await hash(token)).run();
    return json({},200,cabecalho('',0));
  }
  if(!['mes','reservar'].includes(acao)){
    if(!token||!await db.prepare('SELECT 1 FROM sessoes WHERE token=? AND validade>?').bind(await hash(token),Date.now()).first())
      return json({erro:'Entre para acessar a agenda.'},401);
  }
  const atual=await db.prepare('SELECT versao,dados FROM agenda WHERE id=1').first();
  let alterado;
  const regras=criarAgenda({getItem:()=>atual.dados,setItem:(_,valor)=>{alterado=valor;}});
  let resposta;
  try{
    if(acao==='mes'){
      if(!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(dados.mes))throw Error('Mês inválido.');
      const inicio=new Date(dados.mes+'T12:00:00Z');
      const dias={};
      do{
        const day=inicio.toISOString().slice(0,10);
        dias[day]=regras.executar('disponiveis',{day});
        inicio.setUTCDate(inicio.getUTCDate()+1);
      }while(inicio.getUTCDate()!==1);
      return json(dias);
    }
    resposta=regras.executar(acao,dados);
  }catch(e){return json({erro:e instanceof TypeError?'Revise os dados informados.':e.message},400)}
  // Se outra pessoa gravou antes, o pedido não sobrescreve a outra reserva.
  if(alterado){
    const result=await db.prepare('UPDATE agenda SET dados=?,versao=versao+1 WHERE id=1 AND versao=?').bind(alterado,atual.versao).run();
    if(!result.meta.changes)return json({erro:'A agenda mudou. Atualize os horários e tente novamente.'},409);
  }
  return json(resposta);
}
export default {async fetch(request,env){
  try{return await atender(request,env)}catch{return json({erro:'Agenda temporariamente indisponível. Tente de novo.'},503)}
}};
