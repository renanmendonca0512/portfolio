// Uma célula vale número, texto, verdadeiro ou falso, nulo (vazia) ou um erro.
// Erro é um valor, e não uma exceção: ele passa de célula em célula, como no Excel.
export class ErroDeCelula {
  constructor(codigo) {
    this.codigo = codigo;
  }
}

export const DIV = new ErroDeCelula('#DIV/0!');
export const CICLO = new ErroDeCelula('#CICLO!');
export const NOME = new ErroDeCelula('#NOME?');
export const VALOR = new ErroDeCelula('#VALOR!');
export const REF = new ErroDeCelula('#REF!');
export const NUM = new ErroDeCelula('#NÚM!');
export const ND = new ErroDeCelula('#N/D');
export const ehErro = (v) => v instanceof ErroDeCelula;

const NUMERO = /^[+-]?(\d+|\d{1,3}(\.\d{3})+)?(,\d+)?%?$/;

// "1.234,5" e "10%" são números. "1.5" não é: em português o ponto separa milhares.
export function lerNumero(texto) {
  const limpo = texto.trim();
  if (!/\d/.test(limpo) || !NUMERO.test(limpo)) return null;
  const n = Number(limpo.replace('%', '').replaceAll('.', '').replace(',', '.'));
  return limpo.endsWith('%') ? n / 100 : n;
}

export function emNumero(v) {
  if (typeof v === 'number' || ehErro(v)) return v;
  if (v === null) return 0;
  if (typeof v === 'boolean') return Number(v);
  return lerNumero(v) ?? VALOR;
}

export function emTexto(v) {
  if (v === null) return '';
  if (typeof v === 'boolean') return v ? 'VERDADEIRO' : 'FALSO';
  if (typeof v === 'number') return String(arrumar(v)).replace('.', ',');
  return v;
}

export function emLogico(v) {
  if (typeof v === 'boolean' || ehErro(v)) return v;
  if (v === null) return false;
  return typeof v === 'number' ? v !== 0 : VALOR;
}

// 0,1 + 0,2 dá 0,30000000000000004 no computador. O Excel mostra e compara com 15 dígitos.
export const arrumar = (n) => Number(n.toPrecision(15));
export const conferirNumero = (n) => (Number.isFinite(n) ? n : NUM);

const ORDEM = { number: 0, string: 1, boolean: 2 };

// Texto não diferencia maiúsculas. Tipos diferentes seguem a ordem número, texto, lógico.
export function comparar(a, b) {
  if (a === null) a = vazioComo(b);
  if (b === null) b = vazioComo(a);
  if (typeof a !== typeof b) return ORDEM[typeof a] - ORDEM[typeof b];
  if (typeof a === 'string') return a.localeCompare(b, 'pt-BR', { sensitivity: 'accent' });
  return arrumar(Number(a)) - arrumar(Number(b));
}
const vazioComo = (outro) => ({ string: '', boolean: false }[typeof outro] ?? 0);

// O que aparece na grade.
export function mostrar(v) {
  if (ehErro(v)) return v.codigo;
  if (typeof v !== 'number') return emTexto(v);
  if (v !== 0 && (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-6)) return v.toExponential(4).replace('.', ',');
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 6 });
}
