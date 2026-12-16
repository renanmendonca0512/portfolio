# navegador

Faz a Trilha do Consultor e a Fila Justa, que são projetos de servidor, abrirem por um link. **O código que roda é o
mesmo do servidor**: só muda o que está embaixo dele.

| No servidor | Na página |
|---|---|
| Express | `express.js`, com as partes usadas: rotas, parâmetros, corpo, cookies e erros |
| `node:sqlite` | `node.js`, sobre o SQLite oficial em WebAssembly |
| `node:crypto`, `Buffer` | `node.js`, sobre `@noble/hashes` |
| Cabeçalhos e limite de pedidos | `protecao.js`, que só deixa passar |
| Rede | `pagina.js` entrega cada pedido direto à aplicação |

A troca é feita pelo mapa de importação no `index.html` de cada projeto. O banco fica na memória e, ao recarregar, é
guardado na própria aba (`sessionStorage`).

## Como rodar

`npm start` abre o portfólio inteiro em http://localhost:4301, como no GitHub Pages.

`npm install` e `npm test` comparam cada peça com a original: as mesmas rotas no Express de verdade, os mesmos
comandos no `node:sqlite`, os mesmos hashes no `node:crypto`.

## Limites

- Não é um Express completo. Um recurso novo usado num projeto precisa ser acrescentado aqui.
- As senhas são derivadas com custo baixo, para não travar a página. Serve para demonstração, não para guardar dados reais.
- `terceiros/` traz cópias das bibliotecas, porque a página não baixa nada de outros sites.
