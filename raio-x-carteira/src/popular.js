import { gerarHash } from './senhas.js';
import { DATA_BASE, gerarCarteira } from './carteira-ficticia.js';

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
    await consultar('insert into posicao (data_base) values ($1::date)', [dataBase]);
    await consultar('insert into unidades (nome) select jsonb_array_elements_text($1::text::jsonb)', [
      JSON.stringify(carteira.unidades),
    ]);
    await consultar(
      `insert into consultores (unidade_id, nome)
       select u.id, x.nome
         from jsonb_to_recordset($1::text::jsonb) as x(nome text, unidade text)
         join unidades u on u.nome = x.unidade`,
      [JSON.stringify(carteira.consultores)],
    );
    await consultar(
      `insert into cotas (consultor_id, contrato, segmento, credito, vendida_em, cancelada_em)
       select co.id, x.contrato, x.segmento, x.credito, x.vendida_em, x.cancelada_em
         from jsonb_to_recordset($1::text::jsonb)
           as x(consultor text, contrato text, segmento text, credito numeric, vendida_em date, cancelada_em date)
         join consultores co on co.nome = x.consultor`,
      [JSON.stringify(carteira.cotas)],
    );
    await consultar(
      `insert into parcelas (cota_id, numero, vence_em, pago_em)
       select c.id, x.numero, x.vence_em, x.pago_em
         from jsonb_to_recordset($1::text::jsonb)
           as x(contrato text, numero int, vence_em date, pago_em date)
         join cotas c on c.contrato = x.contrato`,
      [JSON.stringify(carteira.parcelas)],
    );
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
