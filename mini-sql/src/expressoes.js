import { ErroSql } from './erro.js';
import { AGREGACOES, FUNCOES } from './funcoes.js';
import { combina, comparar, exigirMesmoTipo, mostrar, nomeDoTipo } from './valores.js';

// Transforma um nó da árvore numa função (linha) => valor.
// Uma linha é um vetor; o escopo diz qual coluna está em cada posição.
// Nada passa por eval: o texto da consulta nunca vira código JavaScript.
export function compilar(expr, escopo) {
  const f = expr.filhos.map((filho) => compilar(filho, escopo));
  const { pos } = expr;

  switch (expr.tipo) {
    case 'literal': return () => expr.valor;
    case 'posicao': return (linha) => linha[expr.indice];
    case 'coluna': {
      const indice = localizar(expr, escopo);
      return (linha) => linha[indice];
    }

    // Em SQL a lógica tem três valores. "Falso e desconhecido" é falso, mas
    // "verdadeiro e desconhecido" continua desconhecido (null).
    case 'and': return (linha) => {
      const a = logico(f[0](linha), pos);
      if (a === false) return false;
      const b = logico(f[1](linha), pos);
      return b === false ? false : a === null || b === null ? null : true;
    };
    case 'or': return (linha) => {
      const a = logico(f[0](linha), pos);
      if (a === true) return true;
      const b = logico(f[1](linha), pos);
      return b === true ? true : a === null || b === null ? null : false;
    };
    case 'not': return (linha) => {
      const a = logico(f[0](linha), pos);
      return a === null ? null : !a;
    };

    case '=': return comparacao(f, pos, (a, b) => a === b);
    case '<>': return comparacao(f, pos, (a, b) => a !== b);
    case '<': return comparacao(f, pos, (a, b) => comparar(a, b) < 0);
    case '<=': return comparacao(f, pos, (a, b) => comparar(a, b) <= 0);
    case '>': return comparacao(f, pos, (a, b) => comparar(a, b) > 0);
    case '>=': return comparacao(f, pos, (a, b) => comparar(a, b) >= 0);

    case '+': return conta(f, pos, (a, b) => a + b);
    case '-': return conta(f, pos, (a, b) => a - b);
    case '*': return conta(f, pos, (a, b) => a * b);
    case '/': return conta(f, pos, (a, b) => a / naoZero(b, pos));
    case '%': return conta(f, pos, (a, b) => a % naoZero(b, pos));
    case 'negativo': return conta(f, pos, (a) => -a);
    case '||': return (linha) => {
      const a = f[0](linha), b = f[1](linha);
      return a === null || b === null ? null : `${a}${b}`;
    };

    case 'nulo': return (linha) => f[0](linha) === null;
    case 'like': return comparacao(f, pos, (a, b) => {
      if (typeof a !== 'string') throw new ErroSql('LIKE só funciona com texto.', pos);
      return combina(a, b);
    });
    case 'in': return pertence(f, pos);
    case 'em': return pertenceAConsulta(f[0], expr.origem, pos);
    case 'escalar': return () => {
      const { linhas } = expr.origem;
      if (linhas.length > 1) throw new ErroSql(`Aqui cabe um valor só, e a subconsulta trouxe ${linhas.length} linhas.`, pos);
      return linhas.length ? linhas[0][0] : null;
    };
    case 'janela': throw new ErroSql('Função com OVER só pode ficar no SELECT ou no ORDER BY, e não dentro de outra.', pos);
    case 'caso': return (linha) => {
      let i = 0;
      while (i < f.length - 1 && logico(f[i](linha), pos) !== true) i += 2;
      return i < f.length - 1 ? f[i + 1](linha) : f.at(-1)(linha);
    };
    case 'funcao': return funcao(expr, f);
    default: throw new Error(`Nó desconhecido: ${expr.tipo}`);
  }
}

// WHERE, ON e HAVING: só passa o que é verdadeiro. Falso e desconhecido ficam de fora.
export function condicao(exprs, escopo) {
  const testes = exprs.map((expr) => ({ pos: expr.pos, testar: compilar(expr, escopo) }));
  return (linha) => testes.every(({ pos, testar }) => logico(testar(linha), pos) === true);
}

function comparacao([a, b], pos, testar) {
  return (linha) => {
    const x = a(linha), y = b(linha);
    if (x === null || y === null) return null;
    exigirMesmoTipo(x, y, pos);
    return testar(x, y);
  };
}

function conta(f, pos, calcular) {
  return (linha) => {
    const valores = f.map((g) => g(linha));
    if (valores.includes(null)) return null;
    const ruim = valores.find((v) => typeof v !== 'number');
    if (ruim !== undefined) throw new ErroSql(`Conta só funciona com número, e ${mostrar(ruim)} é ${nomeDoTipo(ruim)}.`, pos);
    return calcular(...valores);
  };
}

// "x in (1, null)": se x não for 1, a resposta é desconhecida, não falsa.
function pertence([alvo, ...itens], pos) {
  return (linha) => {
    const x = alvo(linha);
    if (x === null) return null;
    let temNulo = false;
    for (const item of itens) {
      const v = item(linha);
      if (v === null) temNulo = true;
      else {
        exigirMesmoTipo(x, v, pos);
        if (x === v) return true;
      }
    }
    return temNulo ? null : false;
  };
}

// O conjunto só é montado na primeira linha, quando a subconsulta já rodou.
function pertenceAConsulta(alvo, origem, pos) {
  let conjunto = null, exemplo;
  return (linha) => {
    conjunto ??= new Set(origem.linhas.map(([v]) => v));
    if (!conjunto.size) return false; // nada está numa lista vazia, nem o nulo
    const x = alvo(linha);
    if (x === null) return null;
    exemplo ??= [...conjunto].find((v) => v !== null) ?? null;
    if (exemplo !== null) exigirMesmoTipo(x, exemplo, pos);
    return conjunto.has(x) ? true : conjunto.has(null) ? null : false;
  };
}

function funcao({ nome, filhos, estrela, distinto, pos }, f) {
  if (AGREGACOES.has(nome)) throw new ErroSql(`${nome}() não pode ser usada aqui. Para filtrar grupos, use HAVING.`, pos);
  const definicao = FUNCOES.get(nome);
  if (!definicao) {
    throw new ErroSql(`Função desconhecida: ${nome}(). Existem: ${[...AGREGACOES.keys(), ...FUNCOES.keys()].join(', ')}.`, pos);
  }
  if (estrela || distinto) throw new ErroSql(`${nome}() não aceita * nem DISTINCT.`, pos);
  const [minimo, maximo = minimo] = definicao.args;
  if (filhos.length < minimo || filhos.length > maximo) {
    throw new ErroSql(`${nome}() recebeu ${filhos.length} argumento(s); o esperado é ${minimo === maximo ? minimo : `de ${minimo} a ${maximo}`}.`, pos);
  }
  return (linha) => {
    const valores = f.map((g) => g(linha));
    if (definicao.nulo) return definicao.calcular(...valores);
    if (valores.includes(null)) return null;
    valores.forEach((v, i) => {
      if (typeof v !== definicao.tipos[i]) throw new ErroSql(`${nome}() não aceita ${nomeDoTipo(v)} (${mostrar(v)}) aqui.`, pos);
    });
    return definicao.calcular(...valores);
  };
}

function logico(valor, pos) {
  if (valor === null || typeof valor === 'boolean') return valor;
  throw new ErroSql(`Esperava uma condição, mas veio ${nomeDoTipo(valor)} (${mostrar(valor)}).`, pos);
}

function naoZero(valor, pos) {
  if (valor === 0) throw new ErroSql('Divisão por zero. Use nullif(divisor, 0) para receber nulo no lugar.', pos);
  return valor;
}

// ---- nomes ----

export function localizar({ tabela, nome, pos }, escopo) {
  const igual = (a, b) => a.toLowerCase() === b.toLowerCase();
  const achadas = escopo.flatMap((c, i) => (igual(c.nome, nome) && (!tabela || igual(c.tabela, tabela)) ? [i] : []));
  if (achadas.length === 1) return achadas[0];

  const completo = tabela ? `${tabela}.${nome}` : nome;
  if (achadas.length > 1) {
    const opcoes = achadas.map((i) => `${escopo[i].tabela}.${escopo[i].nome}`).join(' ou ');
    throw new ErroSql(`"${completo}" existe em mais de uma tabela. Use ${opcoes}.`, pos);
  }
  const parecida = maisParecido(nome, escopo.map((c) => c.nome));
  throw new ErroSql(`Coluna "${completo}" não encontrada.${parecida ? ` Você quis dizer "${parecida}"?` : ''}`, pos);
}

export function maisParecido(nome, opcoes) {
  const [melhor] = opcoes
    .map((opcao) => ({ opcao, distancia: distancia(nome.toLowerCase(), opcao.toLowerCase()) }))
    .sort((a, b) => a.distancia - b.distancia);
  return melhor && melhor.distancia <= Math.max(1, Math.floor(nome.length / 3)) ? melhor.opcao : null;
}

// Levenshtein: quantas letras trocar, pôr ou tirar para ir de a até b.
function distancia(a, b) {
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const linha = [i];
    for (let j = 1; j <= b.length; j++) {
      linha[j] = Math.min(anterior[j] + 1, linha[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior = linha;
  }
  return anterior[b.length];
}

// ---- de volta para texto ----

const nomeCompleto = (c) => (c.tabela ? `${c.tabela}.${c.nome}` : c.nome);

// Escreve a expressão de um jeito único. Serve para mostrar o plano e, com outro
// `nomear`, para saber se duas expressões são a mesma (ver `chave`).
export function escrever(expr, nomear = nomeCompleto) {
  const f = expr.filhos.map((filho) => escrever(filho, nomear));
  switch (expr.tipo) {
    case 'literal': return expr.valor === null ? 'null' : mostrar(expr.valor);
    case 'posicao': return `[${expr.indice}]`;
    case 'coluna': return nomear(expr);
    case 'funcao': return `${expr.nome}(${expr.estrela ? '*' : `${expr.distinto ? 'distinct ' : ''}${f.join(', ')}`})`;
    case 'nulo': return `${f[0]} is null`;
    case 'not': return `not (${f[0]})`;
    case 'negativo': return `-(${f[0]})`;
    case 'in': return `${f[0]} in (${f.slice(1).join(', ')})`;
    case 'caso': return `case(${f.join(', ')})`;
    case 'em': return `${f[0]} in (${expr.nome ?? 'subconsulta'})`;
    case 'escalar': return `(${expr.nome ?? 'subconsulta'})`;
    case 'janela': return escreverJanela(expr, f);
    default: return `(${f[0]} ${expr.tipo} ${f[1]})`;
  }
}

function escreverJanela({ nome, estrela, quantos, descendentes }, f) {
  const partes = f.slice(quantos.args, quantos.args + quantos.partes);
  const ordem = f.slice(quantos.args + quantos.partes).map((texto, i) => texto + (descendentes[i] ? ' desc' : ''));
  const regra = [partes.length && `partition by ${partes.join(', ')}`, ordem.length && `order by ${ordem.join(', ')}`].filter(Boolean).join(' ');
  return `${nome}(${estrela ? '*' : f.slice(0, quantos.args).join(', ')}) over (${regra})`;
}

// "total" e "v.total" podem ser a mesma coluna; pela posição, isso fica claro.
export const chave = (expr, escopo) => escrever(expr, (coluna) => `#${localizar(coluna, escopo)}`);

export function contemAgregacao(expr) {
  return (expr.tipo === 'funcao' && AGREGACOES.has(expr.nome)) || expr.filhos.some(contemAgregacao);
}

// ---- percorrer a árvore ----

// "a and b and c" vira [a, b, c]
export function partes(expr) {
  if (!expr) return [];
  return expr.tipo === 'and' ? expr.filhos.flatMap(partes) : [expr];
}
export const colunasDe = (expr) => (expr.tipo === 'coluna' ? [expr] : expr.filhos.flatMap(colunasDe));
