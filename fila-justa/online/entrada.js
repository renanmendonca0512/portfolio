// Versão online: o mesmo servidor e as mesmas telas, rodando dentro da página.
import { abrir } from '../../navegador/pagina.js';

const SENHA = 'fila-demo';
const SEGREDO = 'segredo-de-demonstracao';

abrir({
  projeto: new URL('../', import.meta.url),
  nome: 'fila',
  sqls: ['tabelas', 'carga'],
  senha: SENHA,
  perfis: [
    { rotulo: 'Gestor', email: 'gestor@exemplo.test' },
    { rotulo: 'Consultora', email: 'consultor@exemplo.test' },
  ],
  acoes: [{ rotulo: 'Enviar 5 leads', fazer: enviarLeads }],
  async montar(novo) {
    const { abrirBanco } = await import('../src/banco.js');
    const { criarApp } = await import('../src/app.js');
    const { criarFila } = await import('../src/fila.js');
    const db = abrirBanco();
    if (novo) await (await import('../src/popular.js')).popular(db, SENHA);
    const fila = criarFila(db);
    const relogio = setInterval(fila.distribuir, 5_000);
    return { app: criarApp(db, fila, { segredo: SEGREDO }), parar: () => clearInterval(relogio) };
  },
});

// Os leads entram pelo mesmo webhook assinado que um site usaria.
async function enviarLeads(pedir) {
  const { pedidoDeExemplo } = await import('../src/exemplo.js');
  for (let i = 0; i < 5; i++) {
    const res = await pedir('/webhook/leads', pedidoDeExemplo(SEGREDO));
    if (!res.ok) throw new Error((await res.json()).erro);
  }
  return 'Cinco leads enviados. A lista se atualiza em até 5 segundos.';
}
