import { gerarHash } from './senhas.js';

const TODOS = [0, 1, 2, 3, 4, 5, 6];
const UTEIS = [1, 2, 3, 4, 5];

// Equipe inventada, com um caso de cada tipo. Três atendem o dia todo, para a
// demonstração funcionar em qualquer horário.
const EQUIPE = [
  { nome: 'Nelson Porto', email: 'gestor@exemplo.test', perfil: 'gestor' },
  { nome: 'Teresa Lima', email: 'consultor@exemplo.test', limite: 6, segmentos: ['imovel', 'auto'], dias: TODOS, entra: '00:00', sai: '23:59' },
  { nome: 'Bento Siqueira', email: 'bento@exemplo.test', limite: 12, segmentos: ['imovel', 'auto', 'servicos'], dias: TODOS, entra: '00:00', sai: '23:59' },
  { nome: 'Clara Nunes', email: 'clara@exemplo.test', limite: 3, segmentos: ['imovel'], dias: TODOS, entra: '00:00', sai: '23:59' },
  { nome: 'Davi Moura', email: 'davi@exemplo.test', limite: 8, segmentos: ['auto', 'servicos'], dias: UTEIS, entra: '09:00', sai: '18:00' },
  { nome: 'Elisa Ramos', email: 'elisa@exemplo.test', limite: 8, segmentos: ['imovel', 'auto'], dias: UTEIS, entra: '09:00', sai: '18:00', ativo: 0 },
];

export async function popular(db, senha) {
  const hash = await gerarHash(senha); // a mesma para todos, só na demonstração
  db.transacao(() => {
    for (const tabela of ['decisoes', 'leads', 'sessoes', 'consultores']) db.gravar(`delete from ${tabela}`);
    for (const c of EQUIPE) {
      db.gravar(
        'insert into consultores (nome, email, senha_hash, perfil, ativo, limite, segmentos, dias, entra, sai) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        c.nome, c.email, hash, c.perfil ?? 'consultor', c.ativo ?? 1, c.limite ?? 1,
        JSON.stringify(c.segmentos ?? []), JSON.stringify(c.dias ?? []), c.entra ?? '09:00', c.sai ?? '18:00',
      );
    }
  });
  return EQUIPE.map((c) => c.email);
}
