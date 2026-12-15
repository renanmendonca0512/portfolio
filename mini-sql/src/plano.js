import { ErroSql } from './erro.js';
import {
  chave, colunasDe, compilar, condicao, contemAgregacao, escrever, localizar, maisParecido, partes,
} from './expressoes.js';
import { planejarGrupos } from './grupos.js';
import { planejarJanelas } from './janela.js';
import { planejarJuncao } from './juncao.js';
import { prepararSubconsultas } from './subconsultas.js';
import { porChaves } from './valores.js';

// Etapa 3: transforma a árvore numa lista de passos.
//
// Cada passo recebe e devolve uma pilha de resultados. "Ler" empilha uma tabela,
// "Juntar" troca as duas de cima por uma, e os outros mudam só a de cima.
// O SQL é escrito SELECT, FROM, WHERE..., mas roda FROM, WHERE, GROUP BY,
// HAVING, SELECT, DISTINCT, ORDER BY, LIMIT. É essa ordem que aparece aqui.

export function planejar(original, originais) {
  // Subconsultas rodam antes, uma vez cada, e o resultado delas vira uma tabela como as outras.
  const { consulta, tabelas, passos } = prepararSubconsultas(original, originais, planejar);
  const passo = (nome, detalhe, fazer) => passos.push({ nome, detalhe, fazer });
  const noTopo = (fazer) => (pilha) => { pilha.push(fazer(pilha.pop())); };

  // FROM e JOIN
  const { fontes, escopo } = reunirFontes(consulta, tabelas);
  const { porFonte, restantes } = distribuirFiltros(consulta, fontes, escopo);
  if (!fontes.length) passo('Começar', 'sem tabela: uma linha vazia', (pilha) => { pilha.push([[]]); });

  fontes.forEach((fonte, i) => {
    const filtros = porFonte[i];
    const passa = condicao(filtros, fonte.escopo);
    passo('Ler', (fonte.nome ?? fonte.apelido) + (filtros.length ? `, só onde ${mostrarTodos(filtros)}` : ''), (pilha) => {
      pilha.push(filtros.length ? fonte.origem.linhas.filter(passa) : fonte.origem.linhas);
    });
    if (i > 0) {
      const { detalhe, juntar } = planejarJuncao(fonte, fontes.slice(0, i).flatMap((f) => f.escopo));
      passo(fonte.esquerda ? 'Juntar (left)' : 'Juntar', detalhe, (pilha) => {
        const direita = pilha.pop();
        pilha.push(juntar(pilha.pop(), direita));
      });
    }
  });

  // WHERE
  if (restantes.length) {
    const passa = condicao(restantes, escopo);
    passo('Filtrar', mostrarTodos(restantes), noTopo((linhas) => linhas.filter(passa)));
  }

  // GROUP BY e HAVING
  const saida = abrirEstrelas(consulta.colunas, escopo);
  const ordem = consulta.ordem.map((o) => ({ ...o, expr: resolverOrdem(o.expr, saida) }));
  if (consulta.distinto) conferirOrdemComDistinct(saida, ordem, escopo);
  const agrupada = consulta.grupos.length > 0 || consulta.tendo
    || [...saida, ...ordem].some(({ expr }) => contemAgregacao(expr));

  let largura = escopo.length;
  if (agrupada) {
    const grupos = consulta.grupos.map((g) => resolverGrupo(g, saida, escopo));
    const { agregacoes, trocar, agrupar } = planejarGrupos(grupos, escopo);
    for (const item of [...saida, ...ordem]) item.expr = trocar(item.expr);
    const tendo = consulta.tendo && trocar(consulta.tendo);
    largura = grupos.length + agregacoes.length;

    const por = grupos.length ? `por ${grupos.map((g) => escrever(g)).join(', ')}` : 'tudo num grupo só';
    const calculos = agregacoes.map((a) => escrever(a.expr)).join(', ');
    passo('Agrupar', por + (calculos ? `; calcular ${calculos}` : ''), noTopo(agrupar));
    if (tendo) {
      const passa = condicao([tendo], escopo);
      passo('Filtrar grupos', escrever(consulta.tendo), noTopo((linhas) => linhas.filter(passa)));
    }
  }

  // Funções de janela: depois de agrupar e antes do SELECT, com todas as linhas ainda à mão.
  for (const { detalhe, calcular } of planejarJanelas([...saida, ...ordem], escopo, largura)) {
    passo('Calcular janela', detalhe, noTopo(calcular));
  }

  // SELECT. As chaves do ORDER BY são calculadas junto, porque depois daqui as
  // colunas que não foram pedidas deixam de existir.
  const valores = saida.map(({ expr }) => compilar(expr, escopo));
  const chaves = ordem.map(({ expr }) => compilar(expr, escopo));
  passo('Calcular colunas', saida.map((c) => c.titulo).join(', '), noTopo((linhas) =>
    linhas.map((linha) => ({ valores: valores.map((f) => f(linha)), chaves: chaves.map((f) => f(linha)) }))));

  if (consulta.distinto) passo('Tirar repetidas', 'linhas iguais viram uma', noTopo(tirarRepetidas));
  if (ordem.length) {
    const texto = consulta.ordem.map((o) => escrever(o.expr) + (o.desc ? ' desc' : '')).join(', ');
    passo('Ordenar', texto, noTopo((linhas) => linhas.sort(porChaves(ordem.map((o) => o.desc)))));
  }
  const { limite, pular } = consulta;
  if (limite !== null || pular) {
    const texto = [limite !== null && `no máximo ${limite}`, pular && `pulando ${pular}`].filter(Boolean).join(', ');
    passo('Cortar', texto, noTopo((linhas) => linhas.slice(pular, limite === null ? undefined : pular + limite)));
  }

  return { passos, titulos: saida.map((c) => c.titulo) };
}

// ---- FROM e WHERE ----

function reunirFontes({ de, juncoes }, tabelas) {
  const nomes = [...tabelas.keys()];
  const fontes = (de ? [de, ...juncoes] : []).map((ref) => {
    if (ref.origem) return { ...ref, escopo: ref.origem.colunas.map((c) => ({ tabela: ref.apelido, nome: c.nome })) };
    const nome = nomes.find((t) => t.toLowerCase() === ref.nome.toLowerCase());
    if (!nome) {
      const parecida = maisParecido(ref.nome, nomes);
      const dica = parecida ? `Você quis dizer "${parecida}"?` : `Existem: ${nomes.join(', ') || 'nenhuma'}.`;
      throw new ErroSql(`Tabela "${ref.nome}" não encontrada. ${dica}`, ref.pos);
    }
    // As linhas são lidas só na hora de rodar: as de uma subconsulta ainda não existem.
    const origem = tabelas.get(nome);
    return { ...ref, origem, escopo: origem.colunas.map((c) => ({ tabela: ref.apelido, nome: c.nome })) };
  });

  const apelidos = new Set();
  for (const { apelido, pos } of fontes) {
    if (apelidos.has(apelido.toLowerCase())) {
      throw new ErroSql(`"${apelido}" aparece duas vezes. Dê um apelido a uma delas.`, pos);
    }
    apelidos.add(apelido.toLowerCase());
  }
  return { fontes, escopo: fontes.flatMap((f) => f.escopo) };
}

// Otimização: filtro que só olha uma tabela é aplicado na leitura dela, antes da
// junção, para juntar menos linhas.
// Exceção: a tabela da direita de um LEFT JOIN. Filtrar antes faria a linha sem par
// voltar preenchida com nulos, quando o WHERE a teria eliminado.
function distribuirFiltros({ onde }, fontes, escopo) {
  const porFonte = fontes.map(() => []);
  const restantes = [];
  const donoDaColuna = fontes.flatMap((f, i) => f.escopo.map(() => i));

  for (const filtro of partes(onde)) {
    if (contemAgregacao(filtro)) {
      throw new ErroSql('WHERE não aceita COUNT, SUM e afins. Para filtrar grupos, use HAVING.', filtro.pos);
    }
    const donos = new Set(colunasDe(filtro).map((c) => donoDaColuna[localizar(c, escopo)]));
    const [dono] = donos;
    if (donos.size === 1 && !fontes[dono].esquerda) porFonte[dono].push(filtro);
    else restantes.push(filtro);
  }
  return { porFonte, restantes };
}

const mostrarTodos = (exprs) => exprs.map((e) => escrever(e)).join(' e ');

// ---- SELECT, GROUP BY e ORDER BY ----

function abrirEstrelas(colunas, escopo) {
  return colunas.flatMap((coluna) => {
    if (!coluna.todas) return [{ ...coluna }];
    const alvo = coluna.tabela?.toLowerCase();
    const achadas = escopo.filter((c) => !alvo || c.tabela.toLowerCase() === alvo);
    if (!achadas.length) {
      throw new ErroSql(alvo ? `Tabela "${coluna.tabela}" não está no FROM.` : 'SELECT * precisa de um FROM.', coluna.pos);
    }
    return achadas.map((c) => ({ expr: { tipo: 'coluna', ...c, filhos: [], pos: coluna.pos }, titulo: c.nome }));
  });
}

// GROUP BY e ORDER BY aceitam o apelido da coluna ou a posição dela (1, 2, 3...).
// Se um apelido tem o nome de uma coluna, o ORDER BY prefere o apelido e o
// GROUP BY prefere a coluna. É a regra do PostgreSQL.
function resolverOrdem(expr, saida) {
  return porPosicao(expr, saida) ?? porApelido(expr, saida) ?? expr;
}

function resolverGrupo(expr, saida, escopo) {
  const existe = expr.tipo === 'coluna' && escopo.some((c) => c.nome.toLowerCase() === expr.nome.toLowerCase());
  const alvo = existe ? expr : resolverOrdem(expr, saida);
  if (contemAgregacao(alvo)) throw new ErroSql('GROUP BY não aceita COUNT, SUM e afins.', expr.pos);
  return alvo;
}

function porPosicao(expr, saida) {
  if (expr.tipo !== 'literal') return null;
  const coluna = saida[expr.valor - 1];
  if (!coluna) throw new ErroSql(`A posição precisa ser um número inteiro de 1 a ${saida.length}.`, expr.pos);
  return coluna.expr;
}

function porApelido(expr, saida) {
  if (expr.tipo !== 'coluna' || expr.tabela) return null;
  return saida.find((c) => c.apelido?.toLowerCase() === expr.nome.toLowerCase())?.expr ?? null;
}

// ---- DISTINCT e ORDER BY ----

// Com DISTINCT, ordenar por algo que não aparece no resultado é ambíguo: linhas
// iguais podem ter chaves diferentes.
function conferirOrdemComDistinct(saida, ordem, escopo) {
  const visiveis = new Set(saida.map((c) => chave(c.expr, escopo)));
  const fora = ordem.find((o) => !visiveis.has(chave(o.expr, escopo)));
  if (fora) throw new ErroSql('Com DISTINCT, só dá para ordenar por colunas que estão no SELECT.', fora.expr.pos);
}

function tirarRepetidas(linhas) {
  const vistas = new Map();
  for (const linha of linhas) {
    const id = JSON.stringify(linha.valores);
    if (!vistas.has(id)) vistas.set(id, linha);
  }
  return [...vistas.values()];
}
