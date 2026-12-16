// A regra inteira, sem banco e sem relógio próprio: com a mesma equipe e a mesma hora, a
// resposta é sempre a mesma. É o que permite explicar e testar cada decisão.

const MAXIMO_SEM_RESPOSTA = 2;

// Para cada consultor, diz se pode receber e, se não pode, todos os motivos.
// `equipe` vem de sql/carga.sql. `local` é { dia: 0 a 6, hora: 'HH:MM' }.
// `prazo` é quantos minutos a pessoa tem para responder.
export function avaliar(equipe, { segmento }, local, prazo = 0) {
  const avaliados = equipe.map((c) => {
    const motivos = [
      !c.ativo && 'está pausado',
      !JSON.parse(c.segmentos).includes(segmento) && 'não atende este segmento',
      !JSON.parse(c.dias).includes(local.dia) && 'não trabalha hoje',
      JSON.parse(c.dias).includes(local.dia) && (local.hora < c.entra || local.hora >= c.sai) && `fora do horário (${c.entra} às ${c.sai})`,
      JSON.parse(c.dias).includes(local.dia) && acabaAntes(c, local.hora, prazo) && `o expediente acaba antes do prazo (${c.sai})`,
      c.abertos >= c.limite && `já está no limite, que é ${c.limite}`,
      c.passou > 0 && 'já passou este lead',
      c.venceu >= MAXIMO_SEM_RESPOSTA && `não respondeu ${c.venceu} vezes`,
    ].filter(Boolean);
    return { id: c.id, nome: c.nome, abertos: c.abertos, limite: c.limite, sem_resposta: c.venceu, conhece: Boolean(c.conhece), ultimo_lead: c.ultimo_lead, motivos };
  });

  // Entre os aptos: primeiro quem ainda não deixou este lead vencer; depois, quem já tem ou
  // teve este cliente; depois, quem ficaria mais folgado; por fim, quem está há mais tempo sem receber.
  const aptos = avaliados.filter((c) => !c.motivos.length).sort((a, b) =>
    a.sem_resposta - b.sem_resposta
    || b.conhece - a.conhece
    || (a.abertos + 1) * b.limite - (b.abertos + 1) * a.limite
    || (a.ultimo_lead ?? '').localeCompare(b.ultimo_lead ?? '')
    || a.id - b.id);

  return {
    escolhido: aptos[0]?.id ?? null,
    avaliacao: [...aptos.map((c, i) => ({ ...c, posicao: i + 1 })), ...avaliados.filter((c) => c.motivos.length)]
      .map(({ ultimo_lead, ...visivel }) => visivel),
  };
}

// Um lead oferecido às 17h58 venceria às 18h03, e a pessoa levaria a falta por ter ido embora.
// Com prazo maior que meio expediente, vale meio expediente: senão ninguém receberia nada.
// Quem atende o dia inteiro não tem expediente que acabe.
function acabaAntes({ entra, sai }, hora, prazo) {
  if (entra === '00:00' && sai === '23:59') return false;
  const [inicio, fim, agora] = [entra, sai, hora].map((h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)));
  return agora >= inicio && agora < fim && agora + Math.min(prazo, (fim - inicio) / 2) > fim;
}

const RELOGIO = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// O servidor pode estar em qualquer fuso. O horário de trabalho é sempre o de Brasília.
export function horaDeBrasilia(data) {
  const partes = Object.fromEntries(RELOGIO.formatToParts(data).map((p) => [p.type, p.value]));
  return { dia: DIAS.indexOf(partes.weekday), hora: `${partes.hour}:${partes.minute}` };
}
