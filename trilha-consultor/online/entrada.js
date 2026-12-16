// Versão online: o mesmo servidor e as mesmas telas, rodando dentro da página.
import { abrir } from '../../navegador/pagina.js';

const SENHA = 'trilha-demo';

abrir({
  projeto: new URL('../', import.meta.url),
  nome: 'trilha',
  sqls: ['tabelas', 'resultado', 'equipe', 'questoes-dificeis'],
  senha: SENHA,
  perfis: [
    { rotulo: 'Direção', email: 'admin@exemplo.test' },
    { rotulo: 'Gestor', email: 'gestor@exemplo.test' },
    { rotulo: 'Consultora', email: 'consultor@exemplo.test' },
  ],
  async montar(novo) {
    const { abrirBanco } = await import('../src/banco.js');
    const { criarApp } = await import('../src/app.js');
    const db = abrirBanco();
    if (novo) await (await import('../src/popular.js')).popular(db, { senha: SENHA });
    return { app: criarApp(db) };
  },
});
