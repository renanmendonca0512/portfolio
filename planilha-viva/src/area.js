import { acompanhar, ajustar } from './lexico.js';
import { COLUNAS, LINHAS, celulasDe, deslocar, lerReferencia, nome } from './referencias.js';
import { ehErro, emTexto } from './valores.js';

// Copia um retângulo. O texto vai para a área de transferência com os valores, separados por
// tabulação, e pode ser colado no Excel. As fórmulas ficam guardadas para colar aqui dentro.
export function copiar(planilha, de, ate) {
  const nomes = celulasDe(de, ate);
  const valorComoTexto = (n) => {
    const v = planilha.valor(n);
    return comAspas(ehErro(v) ? v.codigo : emTexto(v));
  };
  return {
    origem: lerReferencia(nomes[0][0]), nomes,
    formulas: nomes.map((linha) => linha.map(planilha.texto)),
    texto: nomes.map((linha) => linha.map(valorComoTexto).join('\t')).join('\r\n'),
  };
}
const comAspas = (texto) => (/[\t\r\n"]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto);

// Devolve as mudanças a fazer. Se o destino selecionado couber um número exato de cópias,
// a cópia se repete até preencher.
export function colar(copia, de, ate = de) {
  const inicio = { coluna: Math.min(de.coluna, ate.coluna), linha: Math.min(de.linha, ate.linha) };
  const altura = copia.formulas.length, largura = copia.formulas[0].length;
  const caber = (a, b, tamanho) => {
    const selecionado = Math.abs(a - b) + 1;
    return selecionado % tamanho === 0 ? selecionado : tamanho;
  };
  const linhas = caber(de.linha, ate.linha, altura), colunas = caber(de.coluna, ate.coluna, largura);

  const mudancas = {};
  for (let l = 0; l < linhas; l++) {
    for (let c = 0; c < colunas; c++) {
      const coluna = inicio.coluna + c, linha = inicio.linha + l;
      if (coluna >= COLUNAS || linha >= LINHAS) continue;
      const texto = copia.formulas[l % altura][c % largura];
      mudancas[nome(coluna, linha)] = copia.origem
        ? ajustar(texto, coluna - copia.origem.coluna - (c % largura), linha - copia.origem.linha - (l % altura))
        : texto;
    }
  }
  return mudancas;
}

// Recortar e colar. Quem apontava para as células movidas, dentro ou fora delas, continua
// apontando para o mesmo conteúdo. Devolve null se a área não couber no destino.
export function mover(planilha, copia, destino) {
  const { origem, nomes } = copia;
  const colunas = destino.coluna - origem.coluna, linhas = destino.linha - origem.linha;
  if (destino.coluna + nomes[0].length > COLUNAS || destino.linha + nomes.length > LINHAS) return null;
  const movidas = new Set(nomes.flat());
  const mudancas = {};
  for (const [n, texto] of Object.entries(planilha.textos())) {
    if (!movidas.has(n)) mudancas[n] = acompanhar(texto, movidas, colunas, linhas);
  }
  for (const n of movidas) mudancas[n] = '';
  // Por último, porque o destino pode cobrir parte da origem.
  for (const n of movidas) mudancas[deslocar(n, colunas, linhas)] = acompanhar(planilha.texto(n), movidas, colunas, linhas);
  return mudancas;
}

// Texto vindo do Excel ou de outro lugar. Uma célula com quebra de linha chega entre aspas.
export function lerColado(texto) {
  const linhas = [[]];
  const partes = /(?:"((?:[^"]|"")*)"|([^\t\r\n]*))(\t|\r\n|\n|\r|$)/y;
  while (partes.lastIndex < texto.length) {
    const [, entreAspas, simples, fim] = partes.exec(texto);
    linhas.at(-1).push(entreAspas?.replaceAll('""', '"') ?? simples);
    if (fim !== '\t' && partes.lastIndex < texto.length) linhas.push([]);
    if (fim === '\t' && partes.lastIndex === texto.length) linhas.at(-1).push('');
  }
  const largura = Math.max(1, ...linhas.map((l) => l.length));
  return { formulas: linhas.map((l) => Array.from({ length: largura }, (_, i) => l[i] ?? '')) };
}
