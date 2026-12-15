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

// Nulos ficam no fim em ASC e no começo em DESC, como no PostgreSQL.
// descendentes: [false, true] quer dizer "order by a, b desc".
export function porChaves(descendentes) {
  return (a, b) => {
    for (let i = 0; i < descendentes.length; i++) {
      const x = a.chaves[i], y = b.chaves[i];
      if (x === y) continue;
      const r = x === null ? 1 : y === null ? -1 : comparar(x, y);
      if (r !== 0) return descendentes[i] ? -r : r;
    }
    return 0;
  };
}
