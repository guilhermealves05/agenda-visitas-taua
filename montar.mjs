import {readFileSync as ler,writeFileSync,mkdirSync,existsSync} from 'node:fs';
const pasta=existsSync('index.html')?'':'dist/';
const arquivos={};
for(const nome of ['index.html','usuario.js','usuario.css','profissional.html','profissional.js','profissional.css']){
  arquivos[nome]=ler(pasta+nome,'utf8').replace('<head>','<head><meta name="agenda-online" content="1">');
}
const regras=arquivos['usuario.js'].match(/const AgendaLocal = [\s\S]*?\n\}\)\(\);/)[0];
const modulo='const arquivos='+JSON.stringify(arquivos)+';\nfunction criarAgenda(localStorage){\n'+regras+'\nreturn AgendaLocal;\n}\n'+ler('servidor.js','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',modulo);
