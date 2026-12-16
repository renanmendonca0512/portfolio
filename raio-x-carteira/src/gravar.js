// Troca a carteira inteira pela nova. Quem chama abre a transação: ou entra tudo, ou nada muda.
// Usado pelos dados de demonstração, pela importação e pela versão online.
export async function gravarCarteira(consultar, { carteira, dataBase, ficticia = false }) {
  // Uma troca por vez. Quem só consulta não espera: continua vendo a carteira antiga até o fim.
  await consultar('lock table posicao in share row exclusive mode');
  for (const tabela of ['parcelas', 'cotas', 'consultores', 'posicao']) await consultar(`delete from ${tabela}`);
  // Unidade com gestor cadastrado fica, mesmo sem cotas: o acesso dele depende dela.
  await consultar('delete from unidades where not exists (select 1 from usuarios where unidade_id = unidades.id)');
  await consultar('insert into posicao (data_base, ficticia) values ($1::date, $2::boolean)', [dataBase, ficticia]);
  await consultar(
    'insert into unidades (nome) select jsonb_array_elements_text($1::text::jsonb) on conflict (nome) do nothing',
    [JSON.stringify(carteira.unidades)],
  );
  await consultar(
    `insert into consultores (unidade_id, nome)
     select u.id, x.nome
       from jsonb_to_recordset($1::text::jsonb) as x(nome text, unidade text)
       join unidades u on u.nome = x.unidade`,
    [JSON.stringify(carteira.consultores)],
  );
  // Duas unidades podem ter consultores com o mesmo nome.
  await consultar(
    `insert into cotas (consultor_id, contrato, segmento, credito, vendida_em, cancelada_em)
     select co.id, x.contrato, x.segmento, x.credito, x.vendida_em, x.cancelada_em
       from jsonb_to_recordset($1::text::jsonb)
         as x(consultor text, unidade text, contrato text, segmento text, credito numeric, vendida_em date, cancelada_em date)
       join unidades u     on u.nome = x.unidade
       join consultores co on co.nome = x.consultor and co.unidade_id = u.id`,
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
  return { cotas: carteira.cotas.length, parcelas: carteira.parcelas.length };
}
