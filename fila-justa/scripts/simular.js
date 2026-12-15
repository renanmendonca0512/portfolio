// Faz o papel do site ou do anúncio: envia leads fictícios e assinados para o webhook.
// Uso: npm run simular -- 10
import { randomInt, randomUUID } from 'node:crypto';
import { configuracao } from '../src/configuracao.js';
import { SEGMENTOS, assinar } from '../src/webhook.js';

const NOMES = ['Ana', 'Bruno', 'Célia', 'Diego', 'Érica', 'Fábio', 'Graça', 'Hugo', 'Íris', 'Jonas'];
const SOBRENOMES = ['Araújo', 'Brito', 'Couto', 'Dantas', 'Esteves', 'Falcão'];
const ORIGENS = ['Site', 'Anúncio', 'Indicação', 'Evento'];
const um = (lista) => lista[randomInt(lista.length)];

const { porta, segredo } = configuracao();
const quantos = Math.min(Math.max(Number(process.argv[2]) || 5, 1), 100);

for (let i = 0; i < quantos; i++) {
  const corpo = JSON.stringify({
    codigo: randomUUID(),
    nome: `${um(NOMES)} ${um(SOBRENOMES)}`,
    // O DDD 11 com final 0000 a 0999 marca o número como inventado.
    telefone: `(11) 90000-0${String(randomInt(1_000)).padStart(3, '0')}`,
    segmento: um(SEGMENTOS),
    origem: um(ORIGENS),
  });
  const horario = Math.floor(Date.now() / 1_000);
  const res = await fetch(`http://localhost:${porta}/webhook/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Assinatura': `t=${horario},v1=${assinar(segredo, horario, corpo)}` },
    body: corpo,
  }).catch(() => null);
  if (!res) {
    console.error('O servidor não respondeu. Rode "npm start" em outro terminal.');
    process.exit(1);
  }
  console.log(res.status, await res.text());
}
