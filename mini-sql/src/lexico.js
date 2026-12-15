import { ErroSql } from './erro.js';

// Etapa 1: quebra o texto em pedaços (tokens).
//   "where total >= 10"  ->  where | total | >= | 10

export const RESERVADAS = new Set(`select distinct from as join inner left outer on where group by having order
  asc desc limit offset and or not in is null like between case when then else end true false`.split(/\s+/));

const SIMBOLOS = ['<=', '>=', '<>', '!=', '||', '=', '<', '>', '+', '-', '*', '/', '%', '(', ')', ',', '.', ';'];

const INICIO_DE_NOME = /[\p{L}_]/u;
const MEIO_DE_NOME = /[\p{L}\p{N}_]/u;

export function separar(sql) {
  const tokens = [];
  let i = 0;

  while (i < sql.length) {
    const pos = i;
    const c = sql[i];

    if (/\s/.test(c)) {
      i++;
    } else if (sql.startsWith('--', i)) {
      const fim = sql.indexOf('\n', i);
      i = fim === -1 ? sql.length : fim;
    } else if (sql.startsWith('/*', i)) {
      const fim = sql.indexOf('*/', i + 2);
      if (fim === -1) throw new ErroSql('Comentário aberto com /* e não fechado.', pos);
      i = fim + 2;
    } else if (c === "'" || c === '"') {
      const { valor, fim } = lerAspas(sql, i);
      tokens.push({ tipo: c === "'" ? 'texto' : 'nome', valor, pos, fim });
      i = fim;
    } else if (/\d/.test(c)) {
      const [numero] = /^\d+(\.\d+)?/.exec(sql.slice(i, i + 40));
      i += numero.length;
      if (i < sql.length && MEIO_DE_NOME.test(sql[i])) throw new ErroSql(`Número inválido: ${numero}${sql[i]}`, pos);
      tokens.push({ tipo: 'numero', valor: Number(numero), pos, fim: i });
    } else if (INICIO_DE_NOME.test(c)) {
      while (i < sql.length && MEIO_DE_NOME.test(sql[i])) i++;
      const valor = sql.slice(pos, i).toLowerCase();
      tokens.push({ tipo: RESERVADAS.has(valor) ? 'reservada' : 'nome', valor, pos, fim: i });
    } else {
      const simbolo = SIMBOLOS.find((s) => sql.startsWith(s, i));
      if (!simbolo) throw new ErroSql(`Caractere inesperado: ${c}`, pos);
      i += simbolo.length;
      tokens.push({ tipo: 'simbolo', valor: simbolo === '!=' ? '<>' : simbolo, pos, fim: i });
    }
  }

  tokens.push({ tipo: 'fim', valor: 'o fim da consulta', pos: sql.length, fim: sql.length });
  return tokens;
}

// Aspas dobradas dentro do texto valem por uma: 'caixa d''água'.
function lerAspas(sql, inicio) {
  const aspas = sql[inicio];
  let valor = '';
  for (let i = inicio + 1; i < sql.length; i++) {
    if (sql[i] !== aspas) valor += sql[i];
    else if (sql[i + 1] === aspas) valor += sql[i++];
    else return { valor, fim: i + 1 };
  }
  throw new ErroSql(`Faltou fechar as aspas ${aspas}`, inicio);
}
