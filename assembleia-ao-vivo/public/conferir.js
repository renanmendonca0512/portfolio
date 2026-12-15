import { apurar, enderecoDaRodada, horaDaRodada, registrar } from './sorteio.js';

async function buscarNoDrand(rodada) {
  const resposta = await fetch(enderecoDaRodada(rodada));
  if (!resposta.ok) throw new Error(`resposta ${resposta.status}`);
  return (await resposta.json()).randomness;
}

// Refaz a apuração sem confiar no servidor. `guardado` é o que este navegador anotou antes do
// resultado: a rodada anunciada, os lances como apareceram ao fechar e o próprio lance.
// Cada passo volta com ok: true, false ou null, quando não há como conferir daqui.
export async function conferir(estado, guardado = {}, buscar = buscarNoDrand) {
  const { rodada, numero_publico: publico, lances, total, sorteada, vencedora, cota } = estado;
  const passos = [];
  const anotar = (ok, texto) => passos.push({ ok, texto });

  if (guardado.rodada === undefined) {
    anotar(null, 'Você entrou depois do fim. Não dá para saber, daqui, se a rodada foi anunciada antes dos lances.');
  } else {
    anotar(guardado.rodada === rodada, `A rodada usada é a mesma anunciada na abertura: ${guardado.rodada}.`);
  }

  if (guardado.registro === undefined) {
    anotar(null, 'Este navegador não recebeu os lances antes de o número sair. Não dá para saber, daqui, se algum mudou depois.');
  } else {
    const hora = new Date(horaDaRodada(rodada) * 1_000).toLocaleTimeString('pt-BR');
    anotar(guardado.registro === registrar(lances), `Os lances são os mesmos que este navegador recebeu antes de o número existir, às ${hora}.`);
  }

  try {
    anotar(await buscar(rodada) === publico, 'O número usado é o que o drand publicou. Seu navegador buscou direto na fonte.');
  } catch {
    anotar(null, 'Não consegui consultar o drand agora. Confira sua internet e tente de novo.');
  }

  if (cota !== null && guardado.lance !== undefined) {
    const registrado = lances.find((l) => l.numero === cota)?.percentual ?? null;
    anotar(registrado === guardado.lance, guardado.lance === null
      ? 'Nenhum lance foi registrado em seu nome.'
      : 'Seu lance entrou na conta com o valor que você enviou.');
  }

  const cotas = Array.from({ length: total }, (_, i) => i + 1);
  const refeita = await apurar({ publico, cotas, lances });
  anotar(refeita.sorteada === sorteada, `Refazendo o sorteio, a cota sorteada é a ${refeita.sorteada}.`);
  anotar(refeita.vencedora === vencedora, refeita.vencedora === null
    ? 'Não há lance vencedor.'
    : `Refazendo a disputa, o lance vencedor é o da cota ${refeita.vencedora}.`);
  return passos;
}
