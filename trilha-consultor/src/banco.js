import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export const ARQUIVO = fileURLToPath(new URL('../dados/trilha.db', import.meta.url));
export const lerSql = (nome) => readFileSync(new URL(`../sql/${nome}.sql`, import.meta.url), 'utf8');

// Um banco criado por uma versão anterior ganha as colunas que faltam, sem perder nada.
const NOVAS = {
  senha_provisoria: 'integer not null default 0 check (senha_provisoria in (0, 1))',
  entrou_em: 'text',
  saiu_em: 'text',
};
function acrescentarColunas(db) {
  const existentes = db.prepare("select name from pragma_table_info('usuarios')").all().map((c) => c.name);
  for (const [coluna, tipo] of Object.entries(NOVAS)) {
    if (!existentes.includes(coluna)) db.exec(`alter table usuarios add column ${coluna} ${tipo}`);
  }
}

export function abrirBanco(arquivo = ':memory:') {
  if (arquivo !== ':memory:') mkdirSync(dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 3000;');
  db.exec(lerSql('tabelas'));
  acrescentarColunas(db);

  // Preparar uma vez e reusar é bem mais rápido do que preparar a cada chamada.
  const preparadas = new Map();
  const preparar = (sql) => {
    if (!preparadas.has(sql)) preparadas.set(sql, db.prepare(sql));
    return preparadas.get(sql);
  };

  return {
    todos: (sql, ...valores) => preparar(sql).all(...valores),
    um: (sql, ...valores) => preparar(sql).get(...valores) ?? null,
    // Devolve o id criado.
    gravar: (sql, ...valores) => Number(preparar(sql).run(...valores).lastInsertRowid),
    transacao(fazer) {
      db.exec('begin immediate');
      try {
        const resultado = fazer();
        db.exec('commit');
        return resultado;
      } catch (erro) {
        db.exec('rollback');
        throw erro;
      }
    },
    fechar: () => db.close(),
  };
}
