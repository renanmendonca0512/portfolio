import { criarApp } from './app.js';
import { abrirBanco, ARQUIVO } from './banco.js';
import { configuracao } from './configuracao.js';
import { criarFila } from './fila.js';

const { porta, minutos, ...opcoes } = configuracao();
const db = abrirBanco(ARQUIVO);
const fila = criarFila(db, { minutos });
const servidor = criarApp(db, fila, opcoes).listen(porta, (erro) => {
  if (erro) throw erro;
  console.log(`Fila Justa em http://localhost:${porta}`);
});

// Prazos vencem e expedientes começam sem que ninguém clique em nada. O prazo está no
// banco: se o servidor ficar parado, a primeira volta põe tudo em dia.
const relogio = setInterval(() => {
  try {
    fila.distribuir();
  } catch (erro) {
    console.error('Falha ao distribuir:', erro.message);
  }
}, 5_000);

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, () => {
    clearInterval(relogio);
    servidor.close(() => {
      db.fechar();
      process.exit(0);
    });
    servidor.closeIdleConnections();
  });
}
