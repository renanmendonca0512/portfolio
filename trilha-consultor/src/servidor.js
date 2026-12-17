import { criarApp } from './app.js';
import { abrirBanco, ARQUIVO } from './banco.js';

const porta = Number(process.env.PORT) || 4330;
const db = abrirBanco(ARQUIVO);
const producao = process.env.NODE_ENV === 'production';
const app = criarApp(db, {
  producao,
  proxies: Number(process.env.PROXIES) || 0,
});
// A senha de demonstração é pública. Por isso, fora de produção só este computador acessa.
const servidor = app.listen(porta, process.env.HOST || (producao ? undefined : '127.0.0.1'), (erro) => {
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
