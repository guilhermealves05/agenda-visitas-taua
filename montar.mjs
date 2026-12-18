import {readFileSync as ler,writeFileSync,mkdirSync,existsSync} from 'node:fs';
const pasta=existsSync('index.html')?'':'dist/';
const arquivos={};
for(const nome of ['index.html','usuario.js','usuario.css','profissional.html','profissional.js','profissional.css']){
  arquivos[nome]=ler(pasta+nome,'utf8').replace('<head>','<head><meta name="agenda-online" content="1">');
}
const regras=arquivos['usuario.js'].match(/const AgendaLocal = [\s\S]*?\n\}\)\(\);/)[0];
mkdirSync('public',{recursive:true});
for(const [nome,conteudo] of Object.entries(arquivos))writeFileSync('public/'+nome,conteudo);
mkdirSync('netlify/functions',{recursive:true});
const modulo='function criarAgenda(localStorage){\n'+regras+'\nreturn AgendaLocal;\n}\n'+ler('servidor.js','utf8');
writeFileSync('netlify/functions/agenda.mjs',modulo);
