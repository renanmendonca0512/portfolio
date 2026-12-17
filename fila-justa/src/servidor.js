import { criarApp } from './app.js';
import { abrirBanco, ARQUIVO } from './banco.js';
import { configuracao } from './configuracao.js';
import { criarFila } from './fila.js';

const { porta, minutos, diasDeGuarda, ...opcoes } = configuracao();
const db = abrirBanco(ARQUIVO);
const fila = criarFila(db, { minutos });
// A senha de demonstração é pública. Por isso, fora de produção só este computador acessa.
const servidor = criarApp(db, fila, opcoes).listen(porta, process.env.HOST || (opcoes.producao ? undefined : '127.0.0.1'), (erro) => {
  if (erro) throw erro;
  console.log(`Fila Justa em http://localhost:${porta}`);
});

// Prazos vencem e expedientes começam sem que ninguém clique em nada. O prazo está no
// banco: se o servidor ficar parado, a primeira volta põe tudo em dia.
const repetir = (nome, fazer, ms) => setInterval(() => {
  try {
    fazer();
  } catch (erro) {
    console.error(`Falha ao ${nome}:`, erro.message);
  }
}, ms);
const limpar = () => {
  const quantos = fila.apagarAntigos(diasDeGuarda);
  if (quantos) console.log(`Dados pessoais de ${quantos} lead(s) com mais de ${diasDeGuarda} dias foram apagados.`);
};
limpar();
const relogios = [repetir('distribuir', fila.distribuir, 5_000), repetir('apagar leads antigos', limpar, 3_600_000)];

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, () => {
    relogios.forEach(clearInterval);
    servidor.close(() => {
      db.fechar();
      process.exit(0);
    });
    servidor.closeIdleConnections();
  });
}
