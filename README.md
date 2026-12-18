# Agenda Visitas — Jardim Zoobotânico de Tauá

Guilherme Alves dos Santos e Paulo Cosmo da Silva Clarentino  
Análise e Projeto de Sistemas · IFCE Campus Tauá

[Usar a demonstração](https://agenda-visitas-taua-ifce.ga557956.chatgpt.site)

A ideia surgiu do controle de visitas em uma planilha. O visitante escolhe um horário livre e recebe um protocolo. A equipe consulta as reservas, organiza os horários e registra mudanças na agenda.

## Como abrir

Baixe e extraia os arquivos na mesma pasta. Abra index.html no navegador. O sistema usa HTML, CSS e JavaScript puro, sem instalação.

A página inicial usa usuario.css e usuario.js. A área da equipe usa profissional.html, profissional.css e profissional.js.

## Como testar

1. Escolha um dia útil com horários livres. Reserve como visitante individual, sem informar instituição. Use dados fictícios e copie o protocolo.
2. Clique em Agendar outra visita. No mesmo dia, confira que o horário escolhido saiu da lista. Cada horário recebe uma reserva, mesmo quando a visita é individual.
3. Abra Área da equipe e clique em Entrar com conta de demonstração. Consulte a visita pela data e confira o protocolo.
4. Remarque a visita. O primeiro horário volta a ficar livre. Cancele a reserva com um motivo e confira a liberação do segundo horário.
5. Tente agendar um grupo com mais pessoas que a capacidade indicada. A agenda deve impedir a confirmação.

## Armazenamento

Os registros ficam no localStorage do navegador. Para testar as duas áreas, use o mesmo navegador e o mesmo endereço. O site e a cópia local têm agendas separadas. A conta da equipe é demonstrativa. Para uso pela prefeitura, seria necessário um banco de dados compartilhado e controle de acesso no servidor.
