import { criarApp } from './app.js';
import { abrirBanco, configuracaoDoBanco } from './banco.js';
import { abrirSalas } from './salas.js';

const porta = Number(process.env.PORT) || 4340;
const proxies = Number(process.env.PROXIES) || 0;

console.log('Abrindo o banco. Na primeira vez pode demorar.');
const banco = await abrirBanco(configuracaoDoBanco());
const app = criarApp(banco, { producao: process.env.NODE_ENV === 'production', proxies });
const servidor = app.listen(porta, (erro) => {
  if (erro) throw erro;
  console.log(`Assembleia ao Vivo em http://localhost:${porta}`);
});
const salas = await abrirSalas(servidor, banco, { proxies });

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, () => {
    salas.fechar();
    servidor.close(async () => {
      await banco.fechar();
      process.exit(0);
    });
    servidor.closeIdleConnections();
  });
}
