import { comparar } from './valores.js';

// Map, e não objeto: num objeto, "constructor" ou "toString" passariam por função.

// Funções de uma linha. `nulo: true` recebe os nulos; nas outras, nulo entra, nulo sai.
export const FUNCOES = new Map(Object.entries({
  lower: { args: [1], tipos: ['string'], calcular: (t) => t.toLowerCase() },
  upper: { args: [1], tipos: ['string'], calcular: (t) => t.toUpperCase() },
  trim: { args: [1], tipos: ['string'], calcular: (t) => t.trim() },
  length: { args: [1], tipos: ['string'], calcular: (t) => [...t].length },
  substr: { args: [2, 3], tipos: ['string', 'number', 'number'], calcular: recortar },
  abs: { args: [1], tipos: ['number'], calcular: Math.abs },
  round: { args: [1, 2], tipos: ['number', 'number'], calcular: arredondar },
  coalesce: { args: [1, 20], nulo: true, calcular: (...v) => v.find((x) => x !== null) ?? null },
  nullif: { args: [2], nulo: true, calcular: (a, b) => (a === b ? null : a) },
}));

// Funções que resumem várias linhas. Cada grupo ganha um acumulador novo.
// Nulos nem chegam aqui: em SQL, todas elas os ignoram (menos count(*)).
export const AGREGACOES = new Map(Object.entries({
  count: () => {
    let n = 0;
    return { incluir: () => { n++; }, resultado: () => n };
  },
  sum: () => {
    let total = null;
    return { numerica: true, incluir: (v) => { total += v; }, resultado: () => total };
  },
  avg: () => {
    let total = 0, n = 0;
    return { numerica: true, incluir: (v) => { total += v; n++; }, resultado: () => (n ? total / n : null) };
  },
  min: () => extremo((a, b) => comparar(a, b) < 0),
  max: () => extremo((a, b) => comparar(a, b) > 0),
}));

function extremo(ganha) {
  let melhor = null;
  return {
    incluir: (v) => { if (melhor === null || ganha(v, melhor)) melhor = v; },
    resultado: () => melhor,
  };
}

// A contagem começa em 1, como em todo banco. Como no SQLite, início negativo conta do fim, e
// tamanho negativo pega o que vem antes do início.
function recortar(texto, inicio, tamanho = Infinity) {
  const letras = [...texto];
  const de = inicio > 0 ? inicio - 1 : inicio < 0 ? letras.length + inicio : -1;
  const ate = de + tamanho;
  return letras.slice(Math.max(Math.min(de, ate), 0), Math.max(de, ate, 0)).join('');
}

// Arredonda pela escrita decimal: Math.round(1.005 * 100) / 100 daria 1, e não 1.01.
function arredondar(valor, casas = 0) {
  const mover = (n, passos) => {
    const [base, expoente = 0] = String(n).split('e');
    return Number(`${base}e${Number(expoente) + passos}`);
  };
  return Math.sign(valor) * mover(Math.round(mover(Math.abs(valor), casas)), -casas);
}
