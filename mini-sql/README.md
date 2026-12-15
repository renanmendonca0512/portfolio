# Mini SQL

Consulta planilhas CSV com SQL, no navegador ou no terminal. O interpretador é próprio, **sem nenhuma
dependência**: ele lê o texto, monta a árvore, planeja e executa, e mostra cada uma dessas etapas.

Os arquivos são lidos no próprio computador. Não há servidor recebendo dados.

## Como rodar

Precisa do Node.js 22.13 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:4320. Já vêm três tabelas fictícias de uma operação de consórcio.

No terminal, cada arquivo vira uma tabela com o nome dele:

```
node cli.js "select segmento, count(*) from vendas group by segmento" dados/vendas.csv --plano
```

`npm test` roda os testes.

## Como funciona

```
texto ──> tokens ──> árvore ──> passos ──> resultado
      lexico.js  sintatico.js  plano.js   motor.js
```

1. **Léxico.** Quebra o texto em pedaços: palavra, número, símbolo.
2. **Sintático.** Monta a árvore por descida recursiva. A precedência (`and` antes de `or`, `*` antes de
   `+`) vem da ordem em que as funções se chamam.
3. **Plano.** Decide a ordem de execução e faz duas otimizações:
   - filtro que só depende de uma tabela é aplicado antes da junção;
   - junção com igualdade usa um índice, em vez de testar todos os pares.
4. **Execução.** Cada expressão vira uma função, sem `eval`.

## O que aceita

- `SELECT`, `DISTINCT`, apelidos, `JOIN`, `LEFT JOIN`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT`, `OFFSET`
- `AND`, `OR`, `NOT`, `IN`, `BETWEEN`, `LIKE`, `IS NULL`, `CASE`, `||`, `+ - * / %`
- `WITH` e subconsultas no `FROM`, no `JOIN`, no `IN` e no lugar de um valor
- Funções de janela: `row_number`, `rank`, `dense_rank`, `lag`, `lead` e as de grupo, com `PARTITION BY` e `ORDER BY`
- `count`, `sum`, `avg`, `min`, `max`, com `DISTINCT` dentro
- `lower`, `upper`, `trim`, `length`, `substr`, `abs`, `round`, `coalesce`, `nullif`

Não aceita `UNION`, `RIGHT JOIN`, `WITH RECURSIVE`, moldura de janela (`ROWS BETWEEN`), subconsulta que usa colunas da
consulta de fora nem comandos que alteram dados.

## Como sei que está certo

Os testes rodam as mesmas consultas aqui e no **SQLite** e comparam o resultado. São 77 fixas,
500 com filtros sorteados, misturando `AND`, `OR`, `NOT` e nulos, e 300 com funções de janela sorteadas, cheias de
empates. É onde é mais fácil errar.

## Decisões

- **Nulo segue a regra do SQL.** `null = null` é desconhecido, não verdadeiro. Por isso
  `x not in (1, null)` nunca devolve linha, como em qualquer banco.
- **Filtro na tabela da direita de um `LEFT JOIN` não é adiantado.** Adiantar mudaria o resultado: a linha
  sem par voltaria preenchida com nulos.
- **Comparar número com texto dá erro.** O SQLite aceitaria e devolveria vazio, sem explicar o motivo.
- **Divisão sempre com decimais.** `1 / 2` dá `0,5`. Em planilha, é o que se espera.
- **Nulos no fim do `ORDER BY`**, como no PostgreSQL, e ordem alfabética do português.
- **Cada subconsulta roda uma vez, antes da consulta de fora.** O resultado vira uma tabela como as outras, e o plano
  mostra cada passo. Por isso ela não enxerga as colunas da consulta de fora.
- **Data brasileira vira `AAAA-MM-DD` na leitura.** Assim ela ordena e compara na ordem do calendário. Basta uma data
  impossível, como 31/04, para a coluna ficar como texto: nada é adivinhado.
- **CPF e CEP ficam como texto.** Uma coluna só vira número se todos os valores forem números sem zero à
  esquerda e com até 15 dígitos.

## Segurança

- O conteúdo do CSV entra na página como texto, nunca como HTML.
- A política da página (CSP) só permite conexão com o próprio site.
- `LIKE` não usa expressão regular, para um padrão malicioso não travar a página.
- A consulta roda fora da tela, pode ser cancelada e para ao passar de 2 milhões de pares numa junção.
- O CSV baixado neutraliza texto que viraria fórmula no Excel.

## Limites conhecidos

- Tudo fica na memória. Serve para planilhas, não para milhões de linhas.
- Datas são guardadas como texto `AAAA-MM-DD`. Não há conta com datas. Uma coluna no padrão americano, mês antes do dia,
  seria lida como brasileira se nenhum dia passasse de 12.
- Uma coluna em que todos os valores parecem `1.234` é lida como 1,234, e não como mil duzentos e trinta e quatro.
