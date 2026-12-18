# Agenda Visitas — Jardim Zoobotânico da Caatinga · Tauá

Guilherme Alves dos Santos e Paulo Cosmo da Silva Clarentino  
Análise e Projeto de Sistemas · IFCE Campus Tauá

O projeto surgiu a partir do controle de visitas em uma planilha. A ideia é permitir que o visitante consulte a disponibilidade e que a equipe acompanhe as reservas em um só lugar.

A identidade visual é uma adaptação acadêmica inspirada no [perfil do Jardim](https://www.instagram.com/jardimzoobotanico.taua/).

## Como usar

Escolha uma data, selecione o horário e informe os dados da visita. É possível ir sozinho, em família, em grupo ou com uma instituição. Ao confirmar, guarde o protocolo. O comprovante também pode ser impresso.

Na área da equipe, é possível consultar a agenda, remarcar ou cancelar visitas, cadastrar grupos, bloquear horários e gerar relatórios. A senha da equipe não faz parte do código.

Esta é uma agenda acadêmica. Use dados fictícios. As reservas não são ingressos oficiais do jardim.

## Publicar no Netlify

1. Use este projeto na raiz de um repositório no GitHub, incluindo netlify.toml e package.json.
2. No Netlify, selecione Add new project → Import an existing project → GitHub. Escolha o repositório.
3. Deixe a pasta base em branco. O arquivo netlify.toml já define o comando node montar.mjs, a pasta public e as funções em netlify/functions.
4. Em Environment variables, crie SENHA_EQUIPE com uma senha forte e exclusiva. Inclua o escopo Functions se houver seleção de escopos. Não coloque a senha no GitHub.
5. Publique o projeto. Na Área da equipe, use funcionario e a senha definida. Se alterar a variável depois, faça outro deploy.
6. Teste o mesmo endereço em dois aparelhos. A primeira reserva cria os dados no Netlify Blobs. Cada projeto no Netlify tem sua própria agenda.

Não use o envio manual de arquivos estáticos: é o processo de build que ativa a agenda compartilhada e disponibiliza a API.

## Versão local

Para abrir a cópia independente no computador, use index.html da raiz. Os dados ficam no navegador, separados do site publicado. O primeiro acesso da equipe define uma senha local.

## Roteiro de verificação

1. Faça uma reserva individual e confira o protocolo na área da equipe.
2. Consulte a data em outro dispositivo pelo link online. Atualize a página: uma reserva individual em um horário de 30 vagas deve deixar 29 vagas. Uma família de quatro reduz o saldo para 25. Ao chegar a zero, o horário aparece esgotado.
3. Tente reservar para um grupo maior que a capacidade. O sistema deve impedir a confirmação.
4. Remarque a visita e confira se a vaga original ficou livre. Cancele com um motivo e consulte o histórico.
5. Saia da conta da equipe e verifique se o painel exige login novamente.
