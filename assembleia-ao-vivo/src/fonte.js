import { createHash } from 'node:crypto';
import { enderecoDaRodada } from '../public/sorteio.js';

// Busca o número público da rodada. Dá erro se ele ainda não nasceu ou se a resposta não for a esperada.
export async function buscarNumero(rodada) {
  const resposta = await fetch(enderecoDaRodada(rodada), { signal: AbortSignal.timeout(5_000) });
  if (!resposta.ok) throw new Error(`O drand respondeu ${resposta.status}.`);
  return lerRodada(await resposta.json(), rodada);
}

// O número é o hash da assinatura. Conferir isso pega resposta truncada ou de outra rodada;
// a garantia de origem é o HTTPS, e cada navegador busca o número por conta própria.
export function lerRodada({ round, randomness, signature } = {}, rodada) {
  const certo = round === rodada && /^[0-9a-f]+$/.test(signature ?? '')
    && createHash('sha256').update(Buffer.from(signature, 'hex')).digest('hex') === randomness;
  if (!certo) throw new Error('O drand mandou uma resposta inesperada.');
  return randomness;
}
