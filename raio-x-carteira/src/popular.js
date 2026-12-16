import { gerarHash } from './senhas.js';
import { DATA_BASE, gerarCarteira } from './carteira-ficticia.js';
import { gravarCarteira } from './gravar.js';

export const USUARIOS_DEMO = [
  { nome: 'Direção', email: 'diretoria@exemplo.test', perfil: 'diretoria', unidade: null },
  { nome: 'Gestão Norte', email: 'norte@exemplo.test', perfil: 'gestor', unidade: 'Norte' },
  { nome: 'Gestão Sul', email: 'sul@exemplo.test', perfil: 'gestor', unidade: 'Sul' },
];

// Apaga o que existe e grava a carteira fictícia. Ou entra tudo, ou nada muda.
export async function popular(
  banco,
  { senha, carteira = gerarCarteira(), dataBase = DATA_BASE, usuarios = USUARIOS_DEMO },
) {
  const senhaHash = await gerarHash(senha);

  await banco.transacao(async (consultar) => {
    await consultar('truncate sessoes, usuarios, parcelas, cotas, consultores, unidades, posicao restart identity');
    await gravarCarteira(consultar, { carteira, dataBase, ficticia: true });
    for (const u of usuarios) {
      await consultar(
        `insert into usuarios (nome, email, senha_hash, perfil, unidade_id)
         values ($1, $2, $3, $4, (select id from unidades where nome = $5))`,
        [u.nome, u.email, senhaHash, u.perfil, u.unidade],
      );
    }
  });

  return { cotas: carteira.cotas.length, parcelas: carteira.parcelas.length };
}
