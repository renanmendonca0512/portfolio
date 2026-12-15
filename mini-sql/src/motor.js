import { ErroSql } from './erro.js';
import { planejar } from './plano.js';
import { analisar } from './sintatico.js';

const TAMANHO_MAXIMO = 10_000;

// tabelas: Map de nome -> { colunas: [{ nome, tipo }], linhas: [[...]] }
export function executar(sql, tabelas) {
  if (sql.length > TAMANHO_MAXIMO) throw new ErroSql('A consulta passou de 10 mil caracteres.');
  try {
    const { tokens, arvore } = analisar(sql);
    const { passos, titulos } = planejar(arvore, tabelas);
    const pilha = [];
    const plano = passos.map(({ nome, detalhe, fazer }) => {
      const inicio = performance.now();
      const guardadas = fazer(pilha);
      return { nome, detalhe, linhas: guardadas ?? pilha.at(-1).length, ms: performance.now() - inicio };
    });
    return { titulos, linhas: pilha[0].map((l) => l.valores), plano, arvore, tokens: tokens.slice(0, -1) };
  } catch (erro) {
    // Milhares de parênteses aninhados estouram a pilha do JavaScript.
    if (erro instanceof RangeError) throw new ErroSql('A consulta é complexa demais.');
    throw erro;
  }
}
