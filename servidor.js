import {getStore} from '@netlify/blobs';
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
  if(!path.startsWith('api/'))return new Response('Não encontrado',{status:404});
  if(request.method!=='POST'||request.headers.get('Content-Type')!=='application/json'||request.headers.get('Sec-Fetch-Site')==='cross-site')
    return json({erro:'Requisição inválida.'},403);
  const raw=await request.text();
  if(raw.length>12000)return json({erro:'Dados muito extensos.'},413);
  let dados;
  try{dados=JSON.parse(raw)}catch{return json({erro:'Formato inválido.'},400)}
  if(!dados||typeof dados!=='object'||Array.isArray(dados))return json({erro:'Dados inválidos.'},400);
  const acao=path.slice(4);
  const db=getStore({name:'agenda-taua',consistency:'strong'});
  const conta=env.SENHA_EQUIPE;
  const chave=async token=>'sessao-'+await hash(conta+':'+token);
  const cookie='__Host-equipe';
  const token=(request.headers.get('Cookie')||'').split('; ').find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
  const cabecalho=(valor,tempo)=>({'Set-Cookie':cookie+'='+valor+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+tempo});
  if(acao==='login'){
    if(!conta)return json({erro:'Configure SENHA_EQUIPE no Netlify e publique novamente.'},503);
    if(dados.username!=='funcionario'||typeof dados.password!=='string'||await hash(dados.password)!==await hash(conta))
      return json({erro:'Usuário ou senha incorretos.'},401);
    const novo=crypto.randomUUID()+crypto.randomUUID();
    await db.setJSON(await chave(novo),Date.now()+28800000);
    return json({},200,cabecalho(novo,28800));
  }
  if(acao==='logout'){
    if(token)await db.delete(await chave(token));
    return json({},200,cabecalho('',0));
  }
  if(!['mes','reservar'].includes(acao)){
    const validade=token&&conta?await db.get(await chave(token),{type:'json'}):null;
    if(!validade||validade<=Date.now())return json({erro:'Entre para acessar a agenda.'},401);
  }
  const atual=await db.getWithMetadata('reservas',{type:'text'});
  let alterado;
  const regras=criarAgenda({getItem:()=>atual?.data,setItem:(_,valor)=>{alterado=valor;}});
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
    const result=await db.set('reservas',alterado,atual?{onlyIfMatch:atual.etag}:{onlyIfNew:true});
    if(!result.modified)return json({erro:'A agenda mudou. Atualize os horários e tente novamente.'},409);
  }
  return json(resposta);
}
export const config={path:'/api/:acao'};
export default async function agenda(request){
  try{return await atender(request,process.env)}
  catch{return json({erro:'Agenda temporariamente indisponível. Tente de novo.'},503)}
}
