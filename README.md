# Portfólio

[![Testes](https://github.com/renanmendonca0512/portfolio/actions/workflows/testes.yml/badge.svg)](https://github.com/renanmendonca0512/portfolio/actions/workflows/testes.yml)

Ferramentas para operações de consórcio: análise de dados, treinamento e rotina comercial.
JavaScript de ponta a ponta, SQL sem ORM e só dados fictícios.

Sou o [Renan Ferreira Mendonça](https://github.com/renanmendonca0512). Venho de vendas consultivas em consórcio e trabalho com dados e processos.
Contato: renanferrar2021@gmail.com

**[Ver a página com todos os projetos](https://renanmendonca0512.github.io/portfolio/)**

## Para começar

| Projeto | O que faz | Banco |
|---|---|---|
| [Raio-X da Carteira](raio-x-carteira) ([abrir](https://renanmendonca0512.github.io/portfolio/raio-x-carteira/)) | Mostra em que mês de vida as cotas cancelam, por safra, unidade e consultor | PostgreSQL |
| [Mini SQL](mini-sql) ([abrir](https://renanmendonca0512.github.io/portfolio/mini-sql/)) | Consulta planilhas CSV com um interpretador de SQL próprio, sem dependências, e mostra cada etapa | nenhum |
| [Esteira de Dados](esteira-dados) ([abrir](https://renanmendonca0512.github.io/portfolio/esteira-dados/)) | Importa arquivos grandes e continua de onde parou, sem repetir nem perder linha | PostgreSQL |
| [Trilha do Consultor](trilha-consultor) ([abrir](https://renanmendonca0512.github.io/portfolio/trilha-consultor/)) | Treinamentos com quiz, visão da equipe e medição do efeito nas vendas | SQLite |

## Sistema completo

[Ascenda](https://github.com/renanmendonca0512/ascenda-showcase): gestão comercial para equipes de consórcio, com rotina, funil,
vendas, metas e relatórios. O código é privado; o link mostra as telas, com uma empresa fictícia.

## Os outros

| Projeto | O que faz | Banco |
|---|---|---|
| [Alerta de Cancelamento](alerta-cancelamento) ([abrir](https://renanmendonca0512.github.io/portfolio/alerta-cancelamento/)) | Aponta as cotas com mais risco de cancelar, com o motivo, e compara com a regra simples | nenhum |
| [Fila Justa](fila-justa) ([abrir](https://renanmendonca0512.github.io/portfolio/fila-justa/)) | Distribui leads por regra e explica cada decisão | SQLite |
| [Planilha Viva](planilha-viva) ([abrir](https://renanmendonca0512.github.io/portfolio/planilha-viva/)) | Planilha com fórmulas em português que recalcula só o que mudou | nenhum |
| [Confere Planilha](confere-planilha) ([abrir](https://renanmendonca0512.github.io/portfolio/confere-planilha/)) | Acha e corrige problemas em cadastros, explicando cada correção | nenhum |
| [Lance Certo](lance-certo) ([abrir](https://renanmendonca0512.github.io/portfolio/lance-certo/)) | Compara consórcio e financiamento para cada mês possível de contemplação | nenhum |

Cada pasta roda sozinha, tem testes e o próprio README. Os testes rodam no GitHub a cada envio, e os dois projetos
com PostgreSQL são testados também num servidor, com várias conexões disputando o mesmo banco. As decisões gerais estão em [docs/desenho.md](docs/desenho.md).

A Trilha e a Fila Justa são projetos de servidor. Para abrirem pelo link, a pasta [navegador](navegador) roda o mesmo
código dentro da página, com o SQLite compilado para o navegador.

## Segurança e proteção de dados

Ferramenta de vendas lida com dados de clientes. Estas regras valem nos projetos, e todo dado aqui é fictício. Os
detalhes estão na seção "Segurança" do README de cada um.

- **Dado pessoal só quando precisa.** Na Fila Justa, o consultor só vê o nome e o telefone do cliente depois de aceitar o lead. Assim ninguém junta contatos para levar embora.
- **Direito de apagar, como pede a LGPD.** Na Fila Justa, um botão apaga os dados de um cliente a pedido dele. Nome e telefone também somem sozinhos 180 dias depois do atendimento, sem estragar os números da equipe.
- **Arquivo que não sai do computador.** Confere Planilha, Mini SQL e a versão online do Raio-X processam tudo no próprio navegador. Nenhuma planilha é enviada para um servidor.
- **Senha que não vaza junto com o banco.** Senhas guardadas com scrypt e sal, e da sessão só o hash. Quem copiar o banco não consegue entrar. Senha provisória serve só para criar a definitiva.
- **Cada um vê só o que é seu.** A permissão é conferida no servidor. O gestor de uma unidade não vê outra, nem mexendo no endereço da página, e testes automáticos percorrem as rotas com cada perfil.
- **Ataques comuns barrados.** Injeção de SQL, XSS, CSRF e força bruta. Leads chegam com assinatura e não podem ser reenviados, e o CSV exportado não vira fórmula no Excel.

## Como foi feito

O código foi escrito com inteligência artificial (Claude Code), sob a minha condução, e os commits registram isso. Parti da rotina de uma operação de consórcio, que conheço de vendas. Defini o objetivo do portfólio e as exigências que valem para todos os projetos: segurança, SQL à vista, testes automáticos e só dados fictícios. Escolhi o que entrava e o que saía, pedi uma revisão crítica do conjunto e mandei corrigir o que ela apontou.

Os testes rodam no GitHub a cada mudança, e o README de cada projeto traz as regras e os limites conhecidos.
