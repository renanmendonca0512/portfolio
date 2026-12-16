import { randomInt, randomUUID } from 'node:crypto';
import { SEGMENTOS, assinar } from './webhook.js';

const NOMES = ['Ana', 'Bruno', 'Célia', 'Diego', 'Érica', 'Fábio', 'Graça', 'Hugo', 'Íris', 'Jonas'];
const SOBRENOMES = ['Araújo', 'Brito', 'Couto', 'Dantas', 'Esteves', 'Falcão'];
const ORIGENS = ['Site', 'Anúncio', 'Indicação', 'Evento'];
const um = (lista) => lista[randomInt(lista.length)];

// Um lead fictício, já no formato e com a assinatura que o webhook exige.
export function pedidoDeExemplo(segredo) {
  const corpo = JSON.stringify({
    codigo: randomUUID(),
    nome: `${um(NOMES)} ${um(SOBRENOMES)}`,
    // O DDD 11 com final 0000 a 0999 marca o número como inventado.
    telefone: `(11) 90000-0${String(randomInt(1_000)).padStart(3, '0')}`,
    segmento: um(SEGMENTOS),
    origem: um(ORIGENS),
  });
  const horario = Math.floor(Date.now() / 1_000);
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Assinatura': `t=${horario},v1=${assinar(segredo, horario, corpo)}` },
    body: corpo,
  };
}
