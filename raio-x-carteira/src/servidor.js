import { abrirBanco, configuracaoDoBanco } from './banco.js';
import { criarApp } from './app.js';

const porta = Number(process.env.PORT) || 4310;
const banco = await abrirBanco(configuracaoDoBanco());
const app = criarApp(banco, {
  producao: process.env.NODE_ENV === 'production',
  proxies: Number(process.env.PROXIES) || 0,
});

const servidor = app.listen(porta, (erro) => {
  if (erro) throw erro;
  console.log(`Raio-X da Carteira em http://localhost:${porta}`);
});

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, () => {
    servidor.close(async () => {
      await banco.fechar();
      process.exit(0);
    });
    servidor.closeIdleConnections();
  });
}
