import { ErroSql } from './erro.js';
import { compilar, escrever } from './expressoes.js';
import { AGREGACOES } from './funcoes.js';
import { novaConta } from './grupos.js';
import { porChaves } from './valores.js';

// Função de janela: olha para outras linhas sem juntar nenhuma, como em
//   sum(credito) over (partition by unidade order by vendida_em)
//
// Cada uma recebe as linhas da sua parte, já em ordem, e devolve um valor para cada.
// `iguais[i]` é a posição da primeira linha empatada com a linha i.
const DE_POSICAO = new Map(Object.entries({
  row_number: { args: [0, 0], calcular: ({ linhas }) => linhas.map((_, i) => i + 1) },
  rank: { args: [0, 0], calcular: ({ iguais }) => iguais.map((i) => i + 1) },
  dense_rank: { args: [0, 0], calcular: ({ iguais }) => {
    let n = 0;
    return iguais.map((primeira, i) => (primeira === i ? ++n : n));
  } },
  lag: { args: [1, 3], calcular: vizinha(-1) },
  lead: { args: [1, 3], calcular: vizinha(1) },
}));

// lag(x, 2, 0): o x de duas linhas antes ou, se não houver, 0.
function vizinha(sentido) {
  return ({ linhas, args: [valor, distancia, reserva], pos }) => linhas.map((linha, i) => {
    const passos = distancia ? distancia(linha) : 1;
    if (!Number.isInteger(passos) || passos < 0) throw new ErroSql('A distância precisa ser um número inteiro, de 0 para cima.', pos);
    const outra = linhas[i + sentido * passos];
    return outra ? valor(outra) : reserva ? reserva(linha) : null;
  });
}

// Sem ORDER BY, é o total da parte inteira. Com ORDER BY, é o acumulado até a linha, e
// linhas empatadas recebem o mesmo valor. É a regra padrão do SQL.
function acumular(expr, valor, { linhas, iguais }) {
  const conta = novaConta({ expr, valor, criar: AGREGACOES.get(expr.nome) });
  const saida = [];
  for (let i = 0; i < linhas.length;) {
    const primeira = iguais[i];
    let fim = i;
    while (fim < linhas.length && iguais[fim] === primeira) conta.incluir(linhas[fim++]);
    const resultado = conta.resultado();
    while (i < fim) saida[i++] = resultado;
  }
  return saida;
}

// Troca cada função de janela por uma posição no fim da linha, e devolve os passos que a calculam.
// `largura` é quantos valores a linha já tem.
export function planejarJanelas(itens, escopo, largura) {
  const achadas = new Map();
  const trocar = (expr) => {
    if (expr.tipo !== 'janela') return { ...expr, filhos: expr.filhos.map(trocar) };
    const id = escrever(expr);
    if (!achadas.has(id)) achadas.set(id, { expr, indice: largura + achadas.size });
    return { tipo: 'posicao', indice: achadas.get(id).indice, filhos: [], pos: expr.pos };
  };
  for (const item of itens) item.expr = trocar(item.expr);
  return [...achadas.values()].map(({ expr }) => ({ detalhe: escrever(expr), calcular: preparar(expr, escopo) }));
}

function preparar(expr, escopo) {
  const { nome, pos, quantos, estrela, descendentes } = expr;
  const posicao = DE_POSICAO.get(nome);
  if (!posicao && !AGREGACOES.has(nome)) {
    throw new ErroSql(`${nome}() não funciona com OVER. Existem: ${[...DE_POSICAO.keys(), ...AGREGACOES.keys()].join(', ')}.`, pos);
  }
  const [minimo, maximo] = posicao?.args ?? (estrela ? [0, 0] : [1, 1]);
  if (quantos.args < minimo || quantos.args > maximo || (estrela && nome !== 'count')) {
    throw new ErroSql(`${nome}() foi chamada com os argumentos errados.`, pos);
  }
  const prontos = expr.filhos.map((filho) => compilar(filho, escopo));
  const args = prontos.slice(0, quantos.args);
  const partes = prontos.slice(quantos.args, quantos.args + quantos.partes);
  const ordem = prontos.slice(quantos.args + quantos.partes);
  const comparar = porChaves(descendentes);

  return (linhas) => {
    const separadas = new Map();
    linhas.forEach((linha, i) => {
      const id = JSON.stringify(partes.map((f) => f(linha)));
      if (!separadas.has(id)) separadas.set(id, []);
      separadas.get(id).push({ i, linha, chaves: ordem.map((f) => f(linha)) });
    });
    const saida = Array(linhas.length);
    for (const parte of separadas.values()) {
      parte.sort(comparar);
      let primeira = 0;
      const iguais = parte.map((item, i) => {
        if (i > 0 && comparar(parte[i - 1], item) !== 0) primeira = i;
        return primeira;
      });
      const dados = { linhas: parte.map((item) => item.linha), iguais, args, pos };
      const valores = posicao ? posicao.calcular(dados) : acumular(expr, estrela ? () => 1 : args[0], dados);
      parte.forEach((item, i) => { saida[item.i] = [...item.linha, valores[i]]; });
    }
    return saida;
  };
}
