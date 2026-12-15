import { escrever } from '../src/expressoes.js';
import { el } from './elementos.js';

export const abas = {
  resultado: { explicacao: '', desenhar: resultado },
  plano: {
    explicacao: 'O SQL é escrito começando pelo SELECT, mas roda nesta ordem. A barra mostra quantas linhas saíram de cada passo.',
    desenhar: plano,
  },
  arvore: {
    explicacao: 'O texto depois de entendido. O que está mais para dentro é calculado primeiro.',
    desenhar: ({ arvore }) => ramos(daConsulta(arvore)),
  },
  tokens: {
    explicacao: 'A primeira etapa: o texto quebrado em pedaços, cada um com um tipo.',
    desenhar: tokens,
  },
};

function resultado({ titulos, linhas }) {
  if (!linhas.length) return el('p', {}, 'A consulta rodou, mas nenhuma linha atende às condições.');
  const numerica = titulos.map((_, i) => linhas.some((l) => typeof l[i] === 'number'));
  const classe = (i) => ({ className: numerica[i] ? 'num' : '' });
  return el('table', {},
    el('thead', {}, el('tr', {}, ...titulos.map((t, i) => el('th', { scope: 'col', ...classe(i) }, t)))),
    el('tbody', {}, ...linhas.map((linha) => el('tr', {}, ...linha.map((valor, i) => celula(valor, classe(i)))))));
}

function celula(valor, props) {
  if (valor === null) return el('td', { className: `${props.className} nulo` }, 'nulo');
  const texto = typeof valor === 'number' ? valor.toLocaleString('pt-BR', { maximumFractionDigits: 10 }) : String(valor);
  return el('td', props, texto);
}

function plano({ plano: passos }) {
  const maior = Math.max(...passos.map((p) => p.linhas), 1);
  return el('ol', { className: 'plano' }, ...passos.map(({ nome, detalhe, linhas, ms }) => {
    const barra = el('i');
    barra.style.width = `${(linhas / maior) * 100}%`;
    return el('li', {},
      el('strong', {}, nome),
      el('code', {}, detalhe),
      el('span', { className: 'linhas' }, `${linhas.toLocaleString('pt-BR')} ${linhas === 1 ? 'linha' : 'linhas'}`, barra),
      el('small', {}, `${ms.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ms`));
  }));
}

function tokens({ tokens: lista }) {
  return el('div', { className: 'tokens' }, ...lista.map(({ tipo, valor }) =>
    el('span', { className: tipo }, String(valor), el('small', {}, tipo))));
}

// ---- árvore ----

function ramos(lista) {
  return el('ul', { className: 'arvore' }, ...lista.map(({ nome, filhos }) =>
    el('li', {}, el('span', {}, nome), ...(filhos?.length ? [ramos(filhos)] : []))));
}

function daTabela(ref, prefixo) {
  if (ref.consulta) return { nome: `${prefixo}${ref.apelido} =`, filhos: daConsulta(ref.consulta) };
  return { nome: prefixo + (ref.apelido === ref.nome ? ref.nome : `${ref.nome} como ${ref.apelido}`) };
}

function daConsulta({ com, colunas, distinto, de, juncoes, onde, grupos, tendo, ordem, limite, pular }) {
  return [
    ...com.map((c) => ({ nome: `with ${c.nome}`, filhos: daConsulta(c.consulta) })),
    { nome: distinto ? 'select distinct' : 'select', filhos: colunas.map(daColuna) },
    de && { nome: 'from', filhos: [daTabela(de, '')] },
    ...juncoes.map((j) => {
      const { nome, filhos = [] } = daTabela(j, j.esquerda ? 'left join ' : 'join ');
      return { nome, filhos: [...filhos, { nome: 'on', filhos: [daExpressao(j.em)] }] };
    }),
    onde && { nome: 'where', filhos: [daExpressao(onde)] },
    grupos.length && { nome: 'group by', filhos: grupos.map(daExpressao) },
    tendo && { nome: 'having', filhos: [daExpressao(tendo)] },
    ordem.length && {
      nome: 'order by',
      filhos: ordem.map(({ expr, desc }) => (desc ? { nome: 'desc', filhos: [daExpressao(expr)] } : daExpressao(expr))),
    },
    limite !== null && { nome: `limit ${limite}` },
    pular > 0 && { nome: `offset ${pular}` },
  ].filter(Boolean);
}

function daColuna(coluna) {
  if (coluna.todas) return { nome: coluna.tabela ? `${coluna.tabela}.*` : '*' };
  const no = daExpressao(coluna.expr);
  return coluna.apelido ? { nome: `${coluna.apelido} =`, filhos: [no] } : no;
}

function daExpressao(expr) {
  if (expr.consulta) return { nome: expr.tipo === 'em' ? 'in' : 'subconsulta', filhos: [...expr.filhos.map(daExpressao), ...daConsulta(expr.consulta)] };
  if (expr.tipo === 'janela') return daJanela(expr);
  if (!expr.filhos.length) return { nome: escrever(expr) };
  const nome = expr.tipo === 'funcao' ? `${expr.nome}()${expr.distinto ? ' distinct' : ''}` : expr.tipo === 'nulo' ? 'is null' : expr.tipo;
  return { nome, filhos: expr.filhos.map(daExpressao) };
}

function daJanela({ nome, filhos, quantos: { args, partes }, descendentes }) {
  const nos = filhos.map(daExpressao);
  const bloco = (titulo, lista) => (lista.length ? [{ nome: titulo, filhos: lista }] : []);
  const ordem = nos.slice(args + partes).map((no, i) => (descendentes[i] ? { nome: 'desc', filhos: [no] } : no));
  return {
    nome: `${nome}() over`,
    filhos: [...nos.slice(0, args), ...bloco('partition by', nos.slice(args, args + partes)), ...bloco('order by', ordem)],
  };
}
