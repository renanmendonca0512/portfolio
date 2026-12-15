import { abrirBanco, ARQUIVO } from '../src/banco.js';
import { senhaDemo } from '../src/configuracao.js';
import { popular } from '../src/popular.js';

const db = abrirBanco(ARQUIVO);
try {
  const emails = await popular(db, senhaDemo());
  console.log(`Equipe fictícia criada. Os leads anteriores foram apagados.\n${emails.join('\n')}`);
} finally {
  db.fechar();
}
