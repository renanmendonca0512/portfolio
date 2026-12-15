// A conta do sorteio. Este arquivo roda no servidor, para apurar, e no navegador
// de cada participante, para conferir.
//
// 1. Na abertura, o servidor anuncia a rodada do drand que vai decidir. O drand é um número
//    sorteado em conjunto por várias organizações e publicado a cada 3 segundos.
// 2. Os lances fecham e aparecem para todos.
// 3. Só depois nasce o número da rodada. A cota sorteada sai de número + lances.
//
// Quem opera o servidor não conhece o número enquanto ainda dá para mexer nos lances.

const REDE = '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971';
const PRIMEIRA_RODADA = 1_692_803_367;
const INTERVALO = 3;

export const enderecoDaRodada = (rodada) => `https://api.drand.sh/${REDE}/public/${rodada}`;
// Horários em segundos desde 1970.
export const horaDaRodada = (rodada) => PRIMEIRA_RODADA + (rodada - 1) * INTERVALO;
export const rodadaAPartirDe = (hora) => Math.ceil((hora - PRIMEIRA_RODADA) / INTERVALO) + 1;

const emBytes = (texto) => new TextEncoder().encode(texto);

export async function sha256(texto) {
  const resumo = await crypto.subtle.digest('SHA-256', emBytes(texto));
  return [...new Uint8Array(resumo)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const porCota = (lances) => [...lances].sort((a, b) => a.numero - b.numero);

// Todos os lances num texto só: "2:55.50,4:30.00". Igual para todos, em qualquer ordem de chegada.
export const registrar = (lances) => porCota(lances).map((l) => `${l.numero}:${l.percentual.toFixed(2)}`).join(',');

// cotas: [1, 2, 3...]   lances: [{ numero, percentual }]
export async function apurar({ publico, cotas, lances }) {
  const emOrdem = porCota(lances);
  const sorteada = await escolher(cotas, `${publico}|${registrar(lances)}`);

  // Quem foi sorteado já está contemplado e sai da disputa por lance.
  const disputa = emOrdem.filter((l) => l.numero !== sorteada);
  const maior = Math.max(...disputa.map((l) => l.percentual));
  const empatados = disputa.filter((l) => l.percentual === maior);
  // Desempate: a cota mais próxima da sorteada; se ainda empatar, a de número menor.
  const distancia = (l) => Math.abs(l.numero - sorteada);
  empatados.sort((a, b) => distancia(a) - distancia(b) || a.numero - b.numero);
  return { sorteada, vencedora: empatados[0]?.numero ?? null };
}

// Sorteia sem favorecer ninguém. Usar só "hash % quantidade" daria uma chance um
// pouco maior às primeiras cotas; por isso a sobra é descartada e sorteada de novo.
async function escolher(opcoes, texto) {
  const teto = Math.floor(2 ** 32 / opcoes.length) * opcoes.length;
  for (let tentativa = 0; ; tentativa++) {
    const numero = parseInt((await sha256(`${texto}|${tentativa}`)).slice(0, 8), 16);
    if (numero < teto) return opcoes[numero % opcoes.length];
  }
}
