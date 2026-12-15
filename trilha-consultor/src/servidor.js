import { criarApp } from './app.js';
import { abrirBanco, ARQUIVO } from './banco.js';

const porta = Number(process.env.PORT) || 4330;
const db = abrirBanco(ARQUIVO);
const app = criarApp(db, {
  producao: process.env.NODE_ENV === 'production',
  proxies: Number(process.env.PROXIES) || 0,
});
const servidor = app.listen(porta, (erro) => {
  if (erro) throw erro;
  console.log(`Trilha do Consultor em http://localhost:${porta}`);
});

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, () => {
    servidor.close(() => {
      db.fechar();
      process.exit(0);
    });
    servidor.closeIdleConnections();
  });
}
