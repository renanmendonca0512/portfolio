import { ErroSql } from './erro.js';
import { separar } from './lexico.js';

// Etapa 2: transforma os tokens numa árvore.
//
// Descida recursiva: cada nível de precedência é uma função que chama a de cima.
//   ou -> e -> nao -> comparacao -> soma -> produto -> sinal -> atomo
// Por isso "a or b and c" vira or(a, and(b, c)) sem nenhuma regra especial.
//
// Todo nó de expressão tem { tipo, filhos, pos }. Como os filhos ficam sempre no
// mesmo lugar, percorrer ou reescrever a árvore não depende do tipo do nó.

export function analisar(sql) {
  const tokens = separar(sql);
  let i = 0;

  const atual = () => tokens[i];
  const eh = (valor) => atual().valor === valor && (atual().tipo === 'reservada' || atual().tipo === 'simbolo');
  const aceitar = (valor) => (eh(valor) ? tokens[i++] : null);

  function exigir(valor) {
    return aceitar(valor) ?? falhar(`Esperava "${valor.toUpperCase()}"`);
  }
  function falhar(esperado) {
    const { tipo, valor, pos } = atual();
    throw new ErroSql(`${esperado}, mas encontrei ${tipo === 'fim' ? valor : `"${valor}"`}.`, pos);
  }
  function exigirNome(oQue) {
    return atual().tipo === 'nome' ? tokens[i++] : falhar(`Esperava ${oQue}`);
  }
  function lista(lerItem) {
    const itens = [lerItem()];
    while (aceitar(',')) itens.push(lerItem());
    return itens;
  }

  // ---- consulta ----

  function consulta() {
    exigir('select');
    const distinto = Boolean(aceitar('distinct'));
    const colunas = lista(colunaDeSaida);
    const de = aceitar('from') ? tabela() : null;
    const juncoes = [];
    for (let j = de && juncao(); j; j = juncao()) juncoes.push(j);

    const onde = aceitar('where') ? expressao() : null;
    let grupos = [];
    if (aceitar('group')) {
      exigir('by');
      grupos = lista(expressao);
    }
    const tendo = aceitar('having') ? expressao() : null;
    let ordem = [];
    if (aceitar('order')) {
      exigir('by');
      ordem = lista(() => {
        const expr = expressao();
        const desc = Boolean(aceitar('desc'));
        if (!desc) aceitar('asc');
        return { expr, desc };
      });
    }
    const limite = aceitar('limit') ? quantidade('LIMIT') : null;
    const pular = aceitar('offset') ? quantidade('OFFSET') : 0;

    aceitar(';');
    if (atual().tipo !== 'fim') falhar('Esperava o fim da consulta');
    return { distinto, colunas, de, juncoes, onde, grupos, tendo, ordem, limite, pular };
  }

  function colunaDeSaida() {
    const inicio = atual().pos;
    if (aceitar('*')) return { todas: true, tabela: null, pos: inicio };
    if (atual().tipo === 'nome' && tokens[i + 1].valor === '.' && tokens[i + 2].valor === '*') {
      const nome = tokens[i].valor;
      i += 3;
      return { todas: true, tabela: nome, pos: inicio };
    }
    const expr = expressao();
    const fim = tokens[i - 1].fim;
    const apelido = lerApelido();
    const titulo = apelido ?? (expr.tipo === 'coluna' ? expr.nome : sql.slice(inicio, fim));
    return { expr, apelido, titulo };
  }

  function tabela() {
    const { valor: nome, pos } = exigirNome('o nome de uma tabela');
    return { nome, apelido: lerApelido() ?? nome, pos };
  }

  function lerApelido() {
    if (aceitar('as')) return exigirNome('um apelido').valor;
    return atual().tipo === 'nome' ? tokens[i++].valor : null;
  }

  function juncao() {
    const esquerda = Boolean(aceitar('left'));
    if (esquerda) aceitar('outer');
    const interna = !esquerda && aceitar('inner');
    if (!esquerda && !interna && !eh('join')) return null;
    exigir('join');
    const alvo = tabela();
    exigir('on');
    return { ...alvo, esquerda, em: expressao() };
  }

  function quantidade(onde) {
    const { tipo, valor } = atual();
    if (tipo !== 'numero' || !Number.isInteger(valor)) falhar(`${onde} precisa de um número inteiro`);
    i++;
    return valor;
  }

  // ---- expressões, da menor para a maior precedência ----

  const no = (tipo, pos, filhos = [], extra = {}) => ({ tipo, ...extra, filhos, pos });
  const literal = (valor, pos) => no('literal', pos, [], { valor });
  const negar = (expr, pos) => no('not', pos, [expr]);

  function binarios(proximo, operadores) {
    let a = proximo();
    for (;;) {
      const op = operadores.find(eh);
      if (!op) return a;
      const { pos } = tokens[i++];
      a = no(op, pos, [a, proximo()]);
    }
  }

  const expressao = () => binarios(e, ['or']);
  const e = () => binarios(nao, ['and']);

  function nao() {
    const token = aceitar('not');
    return token ? negar(nao(), token.pos) : comparacao();
  }

  function comparacao() {
    const a = soma();
    const { pos } = atual();

    const op = ['=', '<>', '<=', '>=', '<', '>'].find(eh);
    if (op) {
      i++;
      return no(op, pos, [a, soma()]);
    }
    if (aceitar('is')) {
      const negado = aceitar('not');
      exigir('null');
      const teste = no('nulo', pos, [a]);
      return negado ? negar(teste, pos) : teste;
    }

    const negado = aceitar('not');
    const teste = pertinencia(a, pos);
    if (!teste && negado) falhar('Esperava IN, LIKE ou BETWEEN depois de NOT');
    return teste ? (negado ? negar(teste, pos) : teste) : a;
  }

  function pertinencia(a, pos) {
    if (aceitar('like')) return no('like', pos, [a, soma()]);
    if (aceitar('between')) {
      const minimo = soma();
      exigir('and');
      const maximo = soma();
      return no('and', pos, [no('>=', pos, [a, minimo]), no('<=', pos, [a, maximo])]);
    }
    if (aceitar('in')) {
      exigir('(');
      const itens = lista(expressao);
      exigir(')');
      return no('in', pos, [a, ...itens]);
    }
    return null;
  }

  const soma = () => binarios(produto, ['+', '-', '||']);
  const produto = () => binarios(sinal, ['*', '/', '%']);

  function sinal() {
    const token = aceitar('-');
    if (token) return no('negativo', token.pos, [sinal()]);
    aceitar('+');
    return atomo();
  }

  function atomo() {
    const token = atual();
    if (token.tipo === 'numero' || token.tipo === 'texto') {
      i++;
      return literal(token.valor, token.pos);
    }
    if (aceitar('null')) return literal(null, token.pos);
    if (aceitar('true')) return literal(true, token.pos);
    if (aceitar('false')) return literal(false, token.pos);
    if (aceitar('case')) return caso(token.pos);
    if (aceitar('(')) {
      const dentro = expressao();
      exigir(')');
      return dentro;
    }
    if (token.tipo !== 'nome') return falhar('Esperava uma coluna ou um valor');

    i++;
    if (aceitar('(')) return funcao(token);
    if (aceitar('.')) {
      return no('coluna', token.pos, [], { tabela: token.valor, nome: exigirNome('o nome de uma coluna').valor });
    }
    return no('coluna', token.pos, [], { tabela: null, nome: token.valor });
  }

  function funcao({ valor: nome, pos }) {
    if (aceitar('*')) {
      exigir(')');
      return no('funcao', pos, [], { nome, estrela: true });
    }
    const distinto = Boolean(aceitar('distinct'));
    const argumentos = eh(')') ? [] : lista(expressao);
    exigir(')');
    return no('funcao', pos, argumentos, { nome, distinto });
  }

  // Filhos em pares (condição, valor), e o ELSE por último.
  // "case x when 1" é só um jeito curto de escrever "case when x = 1".
  function caso(pos) {
    const alvo = eh('when') ? null : expressao();
    const filhos = [];
    while (aceitar('when')) {
      const condicao = expressao();
      exigir('then');
      filhos.push(alvo ? no('=', condicao.pos, [alvo, condicao]) : condicao, expressao());
    }
    if (!filhos.length) falhar('Esperava "WHEN"');
    filhos.push(aceitar('else') ? expressao() : literal(null, pos));
    exigir('end');
    return no('caso', pos, filhos);
  }

  return { tokens, arvore: consulta() };
}
