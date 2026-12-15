import { ErroSql } from './erro.js';

// Subconsultas podem estar no WITH, no FROM e dentro de expressões. Cada uma roda uma vez, antes
// da consulta de fora, e por isso não enxerga as colunas dela (subconsulta correlacionada).
//
// Devolve uma cópia da consulta em que cada subconsulta virou { origem }: uma tabela que nasce
// vazia e é preenchida pelos passos. A árvore original fica intacta, para ser mostrada na tela.
export function prepararSubconsultas(original, originais, planejar) {
  const passos = [];
  const tabelas = new Map(originais);

  function rodarAntes(consulta, nome) {
    const interna = planejar(consulta, tabelas);
    const origem = { colunas: interna.titulos.map((titulo) => ({ nome: titulo })), linhas: [] };
    passos.push(...interna.passos.map((p) => ({ ...p, nome: `${nome}: ${p.nome[0].toLowerCase()}${p.nome.slice(1)}` })));
    passos.push({ nome: `Guardar ${nome}`, detalhe: interna.titulos.join(', '), fazer: (pilha) => {
      origem.linhas = pilha.pop().map((l) => l.valores);
      return origem.linhas.length;
    } });
    return origem;
  }

  for (const { nome, consulta } of original.com) {
    const origem = rodarAntes(consulta, nome);
    // Se houver um arquivo com o mesmo nome, vale o do WITH.
    for (const outra of [...tabelas.keys()]) if (outra.toLowerCase() === nome.toLowerCase()) tabelas.delete(outra);
    tabelas.set(nome, origem);
  }

  let quantas = 0;
  const naExpressao = (expr) => {
    if (!expr) return expr;
    const filhos = expr.filhos.map(naExpressao);
    if (!expr.consulta) return { ...expr, filhos };
    const nome = `subconsulta ${++quantas}`;
    const origem = rodarAntes(expr.consulta, nome);
    if (origem.colunas.length !== 1) throw new ErroSql(`Esta subconsulta precisa ter uma coluna só, e tem ${origem.colunas.length}.`, expr.pos);
    return { ...expr, filhos, nome, origem };
  };
  const naTabela = (ref) => (ref?.consulta ? { ...ref, origem: rodarAntes(ref.consulta, ref.apelido) } : ref);
  const comExpr = (item) => (item.expr ? { ...item, expr: naExpressao(item.expr) } : item);

  const consulta = {
    ...original,
    de: naTabela(original.de),
    juncoes: original.juncoes.map((j) => ({ ...naTabela(j), em: naExpressao(j.em) })),
    onde: naExpressao(original.onde),
    colunas: original.colunas.map(comExpr),
    grupos: original.grupos.map(naExpressao),
    tendo: naExpressao(original.tendo),
    ordem: original.ordem.map(comExpr),
  };
  return { consulta, tabelas, passos };
}
