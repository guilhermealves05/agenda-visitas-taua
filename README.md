# Agenda Visitas — Jardim Zoobotânico da Caatinga · Tauá

Guilherme Alves dos Santos e Paulo Cosmo da Silva Clarentino  
Análise e Projeto de Sistemas · IFCE Campus Tauá

[Abrir a agenda](https://agenda-visitas-taua-ifce.ga557956.chatgpt.site)

O projeto surgiu a partir do controle de visitas em uma planilha. A ideia é permitir que o visitante consulte a disponibilidade e que a equipe acompanhe as reservas em um só lugar.

A identidade visual é uma adaptação acadêmica inspirada no [perfil do Jardim](https://www.instagram.com/jardimzoobotanico.taua/).

## Como usar

Escolha uma data, selecione o horário e informe os dados da visita. É possível ir sozinho, em família, em grupo ou com uma instituição. Ao confirmar, guarde o protocolo. O comprovante também pode ser impresso.

Na área da equipe, é possível consultar a agenda, remarcar ou cancelar visitas, cadastrar grupos, bloquear horários e gerar relatórios. A senha da equipe não faz parte do código.

Esta é uma agenda acadêmica. Use dados fictícios. As reservas não são ingressos oficiais do jardim.

## Duas formas de executar

- Online: use o link acima. Os aparelhos consultam o mesmo banco de dados. A equipe entra com a conta fornecida pela dupla.
- Local: baixe o projeto, extraia os arquivos e abra index.html. No primeiro acesso da equipe, defina um usuário e uma senha locais. Essa cópia usa o armazenamento do navegador e não envia registros para a agenda online.

## Organização

A interface usa HTML, CSS e JavaScript puro. A área do visitante está em index.html, usuario.css e usuario.js. O painel usa profissional.html, profissional.css e profissional.js.

A versão online usa servidor.js com um Worker e um banco D1. Para gerar o módulo de publicação, execute `node montar.mjs` na pasta do projeto com Node 22 ou superior. A saída é dist/server/index.js. Configure o banco com o nome DB e o segredo EQUIPE_HASH com o SHA-256 hexadecimal de uma senha aleatória forte para o usuário funcionario. O servidor cria as tabelas no primeiro acesso. A hospedagem estática sozinha executa apenas o modo local.

## Roteiro de verificação

1. Faça uma reserva individual e confira o protocolo na área da equipe.
2. Consulte a data em outro dispositivo pelo link online. Atualize a página: o horário ocupado não deve aparecer.
3. Tente reservar para um grupo maior que a capacidade. O sistema deve impedir a confirmação.
4. Remarque a visita e confira se a vaga original ficou livre. Cancele com um motivo e consulte o histórico.
5. Saia da conta da equipe e verifique se o painel exige login novamente.
