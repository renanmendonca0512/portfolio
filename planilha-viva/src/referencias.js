// Endereços: "B3" na tela, { coluna: 1, linha: 2 } nas contas.
export const COLUNAS = 26;
export const LINHAS = 60;

const FORMATO = /^(\$?)([A-Z]+)(\$?)([1-9]\d*)$/;

export const nome = (coluna, linha) => `${String.fromCharCode(65 + coluna)}${linha + 1}`;

export function lerReferencia(texto) {
  const partes = FORMATO.exec(texto.toUpperCase());
  if (!partes) return null;
  const [, fixaColuna, letras, fixaLinha, numero] = partes;
  const coluna = letras.length === 1 ? letras.charCodeAt(0) - 65 : COLUNAS;
  const linha = Number(numero) - 1;
  return {
    coluna, linha, fixaColuna: fixaColuna === '$', fixaLinha: fixaLinha === '$',
    existe: coluna < COLUNAS && linha < LINHAS,
  };
}

// Todas as células de um intervalo, linha por linha. Aceita os cantos em qualquer ordem.
export function celulasDe(a, b) {
  const [c1, c2] = [Math.min(a.coluna, b.coluna), Math.max(a.coluna, b.coluna)];
  const [l1, l2] = [Math.min(a.linha, b.linha), Math.max(a.linha, b.linha)];
  const linhas = [];
  for (let l = l1; l <= l2; l++) {
    const linha = [];
    for (let c = c1; c <= c2; c++) linha.push(nome(c, l));
    linhas.push(linha);
  }
  return linhas;
}

// Desloca uma referência ao colar. O $ prende a coluna ou a linha.
export function deslocar(texto, colunas, linhas, ignorarFixas = false) {
  const r = lerReferencia(texto);
  if (!r.existe) return texto;
  const coluna = r.coluna + (r.fixaColuna && !ignorarFixas ? 0 : colunas);
  const linha = r.linha + (r.fixaLinha && !ignorarFixas ? 0 : linhas);
  if (coluna < 0 || linha < 0 || coluna >= COLUNAS || linha >= LINHAS) return '#REF!';
  return `${r.fixaColuna ? '$' : ''}${String.fromCharCode(65 + coluna)}${r.fixaLinha ? '$' : ''}${linha + 1}`;
}
