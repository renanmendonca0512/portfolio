// Faz o papel do site ou do anúncio: envia leads fictícios e assinados para o webhook.
// Uso: npm run simular -- 10
import { configuracao } from '../src/configuracao.js';
import { pedidoDeExemplo } from '../src/exemplo.js';

const { porta, segredo } = configuracao();
const quantos = Math.min(Math.max(Number(process.argv[2]) || 5, 1), 100);

for (let i = 0; i < quantos; i++) {
  const res = await fetch(`http://localhost:${porta}/webhook/leads`, pedidoDeExemplo(segredo)).catch(() => null);
  if (!res) {
    console.error('O servidor não respondeu. Rode "npm start" em outro terminal.');
    process.exit(1);
  }
  console.log(res.status, await res.text());
}
