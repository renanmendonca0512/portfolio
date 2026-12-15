import { acharFuncao } from './funcoes.js';
import { DIV, ErroDeCelula, NOME, VALOR, comparar, conferirNumero, ehErro, emNumero, emTexto } from './valores.js';

// Percorre a árvore da fórmula. `ler` devolve o valor já calculado de outra célula.
export function calcular(arvore, ler) {
  const contexto = {
    um: (no) => resolver(no),
    lista: (no) => (no.tipo === 'intervalo'
      ? { linhas: no.linhas.map((linha) => linha.map(ler)), intervalo: true }
      : { linhas: [[resolver(no)]], intervalo: no.tipo === 'celula' }),
  };

  function resolver(no) {
    switch (no.tipo) {
      case 'valor': return no.valor;
      case 'erro': return new ErroDeCelula(no.codigo);
      case 'celula': return ler(no.nome);
      // Um intervalo solto não é um valor: =A1:A3 + 1 não diz qual das três somar.
      case 'intervalo': return VALOR;
      case 'negativo': {
        const n = emNumero(resolver(no.a));
        return ehErro(n) ? n : -n;
      }
      case 'conta': return conta(no.operador, resolver(no.a), resolver(no.b));
      case 'funcao': {
        const [minimo, maximo, funcao] = acharFuncao(no.nome) ?? [];
        if (!funcao) return NOME;
        if (no.argumentos.length < minimo || no.argumentos.length > maximo) return VALOR;
        return funcao(no.argumentos, contexto);
      }
      default: throw new Error(`Nó desconhecido: ${no.tipo}`);
    }
  }
  // Fórmula que aponta para uma célula vazia mostra 0, como no Excel.
  return resolver(arvore) ?? 0;
}

function conta(operador, a, b) {
  if (ehErro(a)) return a;
  if (ehErro(b)) return b;
  if (operador === '&') return emTexto(a) + emTexto(b);
  const comparacao = COMPARACOES[operador];
  if (comparacao) return comparacao(comparar(a, b));
  const [x, y] = [emNumero(a), emNumero(b)];
  if (ehErro(x)) return x;
  if (ehErro(y)) return y;
  if (operador === '/' && y === 0) return DIV;
  return conferirNumero(CONTAS[operador](x, y));
}

const CONTAS = {
  '+': (x, y) => x + y, '-': (x, y) => x - y, '*': (x, y) => x * y, '/': (x, y) => x / y, '^': (x, y) => x ** y,
};
const COMPARACOES = {
  '=': (c) => c === 0, '<>': (c) => c !== 0, '<': (c) => c < 0, '<=': (c) => c <= 0, '>': (c) => c > 0, '>=': (c) => c >= 0,
};
