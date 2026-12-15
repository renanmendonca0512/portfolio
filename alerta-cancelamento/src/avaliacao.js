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
