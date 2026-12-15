import { criarSorteio } from './sorteio.js';

// Agrupa notas iguais, da maior para a menor. Empate é tratado como empate: dentro do
// grupo não há ordem, então nenhuma medida pode ganhar com a ordem em que os dados vieram.
function grupos(notas, alvos) {
  const ordem = notas.map((nota, i) => ({ nota, alvo: alvos[i] })).sort((a, b) => b.nota - a.nota);
  const lista = [];
  for (const { nota, alvo } of ordem) {
    if (lista.at(-1)?.nota !== nota) lista.push({ nota, total: 0, positivos: 0 });
    lista.at(-1).total++;
    lista.at(-1).positivos += alvo;
  }
  return lista;
}

// Chance de uma cota que cancelou ter nota maior que uma que ficou. 0,5 é cara ou coroa.
export function auc(notas, alvos) {
  let positivosAcima = 0, favoraveis = 0, negativos = 0;
  for (const { total, positivos } of grupos(notas, alvos)) {
    const ficaram = total - positivos;
    favoraveis += ficaram * (positivosAcima + positivos / 2);
    positivosAcima += positivos;
    negativos += ficaram;
  }
  if (!positivosAcima || !negativos) throw new Error('É preciso haver cotas dos dois tipos.');
  return favoraveis / (positivosAcima * negativos);
}

// Posição N: quantos cancelamentos são alcançados ao contatar as N primeiras.
export function alcance(notas, alvos) {
  const acumulado = [0];
  for (const { total, positivos } of grupos(notas, alvos)) {
    for (let i = 0; i < total; i++) acumulado.push(acumulado.at(-1) + positivos / total);
  }
  return acumulado;
}

// A vantagem de uma nota sobre a outra pode ser sorte deste grupo de cotas. Para medir, sorteia
// o grupo de novo muitas vezes, com repetição (bootstrap), e refaz a comparação. As duas notas
// são sempre avaliadas nas mesmas cotas sorteadas. Devolve, para cada quantidade de contatos, a
// faixa onde caíram 95% das diferenças e em quantas voltas a primeira nota alcançou mais.
export function margemDaVantagem(notasA, notasB, alvos, quantidades, { voltas = 1_000, sorteio = criarSorteio(1) } = {}) {
  const total = alvos.length;
  const ordens = [notasA, notasB].map((notas) => notas.map((_, i) => i).sort((a, b) => notas[b] - notas[a]));
  const diferencas = quantidades.map(() => new Float64Array(voltas));
  const vezes = new Uint16Array(total);
  for (let v = 0; v < voltas; v++) {
    vezes.fill(0);
    for (let i = 0; i < total; i++) vezes[Math.floor(sorteio() * total)]++;
    const a = alcanceComRepeticao(notasA, ordens[0], alvos, vezes, quantidades);
    const b = alcanceComRepeticao(notasB, ordens[1], alvos, vezes, quantidades);
    quantidades.forEach((_, q) => { diferencas[q][v] = a[q] - b[q]; });
  }
  return diferencas.map((lista) => {
    lista.sort();
    const posicao = (parte) => lista[Math.round(parte * (voltas - 1))];
    return { de: posicao(0.025), ate: posicao(0.975), vence: lista.filter((d) => d > 0).length / voltas };
  });
}

// O mesmo que alcance(), com cada cota valendo `vezes`. Anda uma vez só pela ordem já pronta.
function alcanceComRepeticao(notas, ordem, alvos, vezes, quantidades) {
  const saida = [];
  let q = 0, contatos = 0, positivos = 0;
  for (let i = 0; i < ordem.length && q < quantidades.length;) {
    const nota = notas[ordem[i]];
    let noGrupo = 0, positivosNoGrupo = 0;
    for (; i < ordem.length && notas[ordem[i]] === nota; i++) {
      noGrupo += vezes[ordem[i]];
      positivosNoGrupo += vezes[ordem[i]] * alvos[ordem[i]];
    }
    for (; q < quantidades.length && quantidades[q] <= contatos + noGrupo; q++) {
      saida.push(positivos + (noGrupo ? (positivosNoGrupo * (quantidades[q] - contatos)) / noGrupo : 0));
    }
    contatos += noGrupo;
    positivos += positivosNoGrupo;
  }
  return saida;
}

// Se o modelo diz 30%, cerca de 30 em cada 100 devem cancelar. Faixas com a mesma
// quantidade de cotas, para nenhuma ficar vazia.
export function calibracao(chances, alvos, faixas = 10) {
  const ordem = chances.map((chance, i) => ({ chance, alvo: alvos[i] })).sort((a, b) => a.chance - b.chance);
  return Array.from({ length: faixas }, (_, f) => {
    const parte = ordem.slice(Math.round((f * ordem.length) / faixas), Math.round(((f + 1) * ordem.length) / faixas));
    const media = (campo) => parte.reduce((s, c) => s + c[campo], 0) / parte.length;
    return { total: parte.length, previsto: media('chance'), observado: media('alvo') };
  });
}
