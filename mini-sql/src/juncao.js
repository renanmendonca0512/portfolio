import { ErroSql } from './erro.js';
import { colunasDe, compilar, condicao, contemAgregacao, escrever, localizar, partes } from './expressoes.js';
import { nomeDoTipo } from './valores.js';

const MAXIMO_DE_LINHAS = 2_000_000;

// Com igualdade no ON, monta um índice da tabela da direita e procura direto
// (n + m passos). Sem igualdade, só resta testar todos os pares (n × m).
export function planejarJuncao(fonte, escopoEsquerda) {
  const escopo = [...escopoEsquerda, ...fonte.escopo];
  const pares = [];
  const resto = [];
  for (const parte of partes(fonte.em)) {
    const par = separarLados(parte, escopo, escopoEsquerda.length);
    if (par) pares.push(par);
    else resto.push(parte);
  }

  const chavesE = pares.map((p) => compilar(p.esquerda, escopo));
  const chavesD = pares.map((p) => compilar(p.direita, fonte.escopo));
  const passa = condicao(resto, escopo);
  const semPar = fonte.escopo.map(() => null);

  function juntar(esquerda, direita) {
    pares.forEach(({ pos }, i) => conferirTipos(primeiroValor(esquerda, chavesE[i]), primeiroValor(direita, chavesD[i]), pos));
    const indice = pares.length ? indexar(direita, chavesD) : null;
    const saida = [];
    let testados = 0;

    for (const e of esquerda) {
      const candidatas = indice ? indice.get(idDaChave(e, chavesE)) ?? [] : direita;
      testados += candidatas.length;
      if (testados > MAXIMO_DE_LINHAS) {
        throw new ErroSql('A junção passou de 2 milhões de pares. Confira se falta uma igualdade no ON.', fonte.pos);
      }
      let achou = false;
      for (const d of candidatas) {
        const linha = e.concat(d);
        if (!passa(linha)) continue;
        achou = true;
        saida.push(linha);
      }
      if (!achou && fonte.esquerda) saida.push(e.concat(semPar));
    }
    return saida;
  }

  const metodo = pares.length ? 'por índice' : 'testando todos os pares';
  return { detalhe: `${metodo}: ${escrever(fonte.em)}`, juntar };
}

// De "a.id = b.id", descobre qual lado pertence a qual tabela. Se não der, devolve null.
function separarLados({ tipo, filhos, pos }, escopo, corte) {
  if (tipo !== '=' || filhos.some(contemAgregacao)) return null;
  const lados = filhos.map((expr) => {
    const usados = new Set(colunasDe(expr).map((c) => (localizar(c, escopo) < corte ? 'esquerda' : 'direita')));
    return usados.size === 1 ? [...usados][0] : null;
  });
  if (!lados.includes('esquerda') || !lados.includes('direita')) return null;
  return { [lados[0]]: filhos[0], [lados[1]]: filhos[1], pos };
}

function indexar(linhas, chaves) {
  const indice = new Map();
  for (const linha of linhas) {
    const id = idDaChave(linha, chaves);
    if (id === null) continue;
    if (indice.has(id)) indice.get(id).push(linha);
    else indice.set(id, [linha]);
  }
  return indice;
}

// Nulo não é igual a nada, nem a outro nulo: essas linhas não formam par.
function idDaChave(linha, chaves) {
  const valores = chaves.map((f) => f(linha));
  return valores.includes(null) ? null : JSON.stringify(valores);
}

function primeiroValor(linhas, f) {
  for (const linha of linhas) {
    const v = f(linha);
    if (v !== null) return v;
  }
  return null;
}

// Código 12 (número) nunca acharia '12' (texto), e a junção voltaria vazia sem explicação.
function conferirTipos(a, b, pos) {
  if (a === null || b === null || typeof a === typeof b) return;
  throw new ErroSql(`A junção compara ${nomeDoTipo(a)} com ${nomeDoTipo(b)}, então nunca acharia par.`, pos);
}
