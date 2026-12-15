import { ErroSql } from './erro.js';

const alfabeto = new Intl.Collator('pt-BR');
const NOMES = { number: 'número', string: 'texto', boolean: 'verdadeiro/falso' };

export const nomeDoTipo = (valor) => NOMES[typeof valor];

// Ordem única para <, ORDER BY, MIN e MAX. "Álvaro" fica perto de "Alvaro".
// Datas AAAA-MM-DD são texto, e a ordem do texto já é a ordem do calendário.
export function comparar(a, b) {
  return typeof a === 'string' ? alfabeto.compare(a, b) : a - b;
}

export function exigirMesmoTipo(a, b, pos) {
  if (typeof a === typeof b) return;
  throw new ErroSql(
    `Não dá para comparar ${nomeDoTipo(a)} com ${nomeDoTipo(b)} (${mostrar(a)} e ${mostrar(b)}).`,
    pos,
  );
}

export const mostrar = (valor) => (typeof valor === 'string' ? `'${valor}'` : String(valor));

// LIKE: % vale qualquer trecho, _ vale um caractere.
// Não usa RegExp: um padrão como '%a%a%a%a%b' poderia travar a página.
export function combina(texto, padrao) {
  const t = [...texto], p = [...padrao];
  let i = 0, j = 0, porcento = -1, retomar = 0;
  while (i < t.length) {
    if (j < p.length && p[j] === '%') {
      porcento = j++;
      retomar = i;
    } else if (j < p.length && (p[j] === '_' || p[j] === t[i])) {
      i++;
      j++;
    } else if (porcento !== -1) {
      j = porcento + 1;
      i = ++retomar;
    } else {
      return false;
    }
  }
  while (p[j] === '%') j++;
  return j === p.length;
}
