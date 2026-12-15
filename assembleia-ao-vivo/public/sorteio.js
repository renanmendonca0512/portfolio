// A conta do sorteio. Este arquivo roda no servidor, para apurar, e no navegador
// de cada participante, para conferir.
//
// 1. Antes dos lances, o servidor publica o hash de uma semente secreta (compromisso).
// 2. Depois, revela a semente. Quem quiser confere que o hash bate: ela não foi trocada.
// 3. A cota sorteada sai de semente + lances recebidos. Os lances mudam o resultado, e
//    por isso nem quem conhece a semente sabe quem ganha antes de encerrar.

const emBytes = (texto) => new TextEncoder().encode(texto);

export async function sha256(texto) {
  const resumo = await crypto.subtle.digest('SHA-256', emBytes(texto));
  return [...new Uint8Array(resumo)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// cotas: [1, 2, 3...]   lances: [{ numero, percentual }]
export async function apurar({ semente, cotas, lances }) {
  const emOrdem = [...lances].sort((a, b) => a.numero - b.numero);
  const registro = emOrdem.map((l) => `${l.numero}:${l.percentual.toFixed(2)}`).join(',');
  const sorteada = await escolher(cotas, `${semente}|${registro}`);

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
