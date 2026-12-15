import { ErroSql } from './erro.js';
import { chave, compilar, contemAgregacao } from './expressoes.js';
import { AGREGACOES } from './funcoes.js';
import { nomeDoTipo } from './valores.js';

// Depois de agrupar, a linha passa a ser [valor de cada grupo..., cada agregação...].
// `trocar` reescreve as expressões para ler dessas posições.
export function planejarGrupos(grupos, escopo) {
  const posicoes = new Map(grupos.map((g, i) => [chave(g, escopo), i]));
  const agregacoes = [];
  const naPosicao = (indice, pos) => ({ tipo: 'posicao', indice, filhos: [], pos });

  function trocar(expr) {
    const id = chave(expr, escopo);
    if (posicoes.has(id)) return naPosicao(posicoes.get(id), expr.pos);

    if (expr.tipo === 'funcao' && AGREGACOES.has(expr.nome)) {
      conferirAgregacao(expr);
      const valor = expr.estrela ? () => 1 : compilar(expr.filhos[0], escopo);
      posicoes.set(id, grupos.length + agregacoes.length);
      agregacoes.push({ expr, valor, criar: AGREGACOES.get(expr.nome) });
      return naPosicao(posicoes.get(id), expr.pos);
    }
    if (expr.tipo === 'coluna') {
      throw new ErroSql(
        `"${expr.nome}" tem vários valores em cada grupo. Ponha no GROUP BY ou dentro de uma função, como max(${expr.nome}).`,
        expr.pos,
      );
    }
    return { ...expr, filhos: expr.filhos.map(trocar) };
  }

  const chaves = grupos.map((g) => compilar(g, escopo));
  const novoGrupo = (valores) => ({ valores, contas: agregacoes.map(novaConta) });

  function agrupar(linhas) {
    const achados = new Map();
    // Sem GROUP BY existe sempre um grupo, mesmo sem linhas: count(*) devolve 0.
    if (!grupos.length) achados.set('[]', novoGrupo([]));

    for (const linha of linhas) {
      const valores = chaves.map((f) => f(linha));
      const id = JSON.stringify(valores);
      if (!achados.has(id)) achados.set(id, novoGrupo(valores));
      for (const conta of achados.get(id).contas) conta.incluir(linha);
    }
    return [...achados.values()].map((g) => [...g.valores, ...g.contas.map((c) => c.resultado())]);
  }

  return { agregacoes, trocar, agrupar };
}

function conferirAgregacao({ nome, filhos, estrela, pos }) {
  if (estrela && nome !== 'count') throw new ErroSql(`${nome}(*) não existe. Use ${nome}(coluna).`, pos);
  if (!estrela && filhos.length !== 1) throw new ErroSql(`${nome}() precisa de uma coluna.`, pos);
  if (filhos.some(contemAgregacao)) throw new ErroSql('Uma função de grupo não pode ficar dentro de outra.', pos);
}

export function novaConta({ expr, valor, criar }) {
  const { numerica, incluir, resultado } = criar();
  const vistos = expr.distinto ? new Set() : null;
  return {
    resultado,
    incluir(linha) {
      const v = valor(linha);
      if (v === null || vistos?.has(v)) return;
      if (numerica && typeof v !== 'number') {
        throw new ErroSql(`${expr.nome}() só funciona com número, e "${v}" é ${nomeDoTipo(v)}.`, expr.pos);
      }
      vistos?.add(v);
      incluir(v);
    },
  };
}
