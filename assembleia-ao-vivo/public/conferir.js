import { apurar, sha256 } from './sorteio.js';

// Refaz a apuração sem confiar no servidor. `guardado` é o que este navegador anotou
// enquanto os lances estavam abertos: o compromisso e o próprio lance.
export async function conferir(estado, guardado = {}) {
  const { semente, compromisso, lances, total, sorteada, vencedora, cota } = estado;
  const passos = [];
  const anotar = (ok, texto) => passos.push({ ok, texto });

  const referencia = guardado.compromisso ?? compromisso;
  anotar(await sha256(semente) === referencia, guardado.compromisso
    ? 'A semente revelada corresponde ao código que este navegador guardou antes do resultado.'
    : 'A semente revelada corresponde ao código publicado. Você entrou depois do fim, então o código não foi guardado antes.');

  if (cota !== null && guardado.lance !== undefined) {
    const registrado = lances.find((l) => l.numero === cota)?.percentual ?? null;
    anotar(registrado === guardado.lance, guardado.lance === null
      ? 'Nenhum lance foi registrado em seu nome.'
      : 'Seu lance entrou na conta com o valor que você enviou.');
  }

  const cotas = Array.from({ length: total }, (_, i) => i + 1);
  const refeita = await apurar({ semente, cotas, lances });
  anotar(refeita.sorteada === sorteada, `Refazendo o sorteio, a cota sorteada é a ${refeita.sorteada}.`);
  anotar(refeita.vencedora === vencedora, refeita.vencedora === null
    ? 'Não há lance vencedor.'
    : `Refazendo a disputa, o lance vencedor é o da cota ${refeita.vencedora}.`);
  return passos;
}
