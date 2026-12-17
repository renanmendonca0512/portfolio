import { abrirBanco, configuracaoDoBanco } from './banco.js';
import { criarApp } from './app.js';

const porta = Number(process.env.PORT) || 4310;
const banco = await abrirBanco(configuracaoDoBanco());
const producao = process.env.NODE_ENV === 'production';
const app = criarApp(banco, {
  producao,
  proxies: Number(process.env.PROXIES) || 0,
});

// A senha de demonstração é pública. Por isso, fora de produção só este computador acessa.
const servidor = app.listen(porta, process.env.HOST || (producao ? undefined : '127.0.0.1'), (erro) => {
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
