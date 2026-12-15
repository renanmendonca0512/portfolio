// Compara o banco com o resultado esperado do arquivo de exemplo, campo por campo.
export async function comparar(banco, { contratos, rejeitadas, linhas }) {
  const diferencas = [];
  const gravados = await banco.consultar(
    `select contrato, cliente, segmento, credito::text as credito, data_venda::text as data_venda,
            situacao, atualizado_em::text as atualizado_em, linha
       from contratos`,
  );
  const [outros] = await banco.consultar(
    `select (select count(*) from rejeitadas)::int as rejeitadas,
            (select sum(linhas) from arquivos)::int as linhas,
            (select count(*) from lotes where situacao <> 'feito')::int as lotes_abertos`,
  );

  if (gravados.length !== contratos.size) diferencas.push(`${gravados.length} contratos, esperados ${contratos.size}`);
  if (outros.rejeitadas !== rejeitadas) diferencas.push(`${outros.rejeitadas} rejeitadas, esperadas ${rejeitadas}`);
  if (outros.linhas !== linhas) diferencas.push(`${outros.linhas} linhas lidas, esperadas ${linhas}`);
  if (outros.lotes_abertos) diferencas.push(`${outros.lotes_abertos} lotes sem terminar`);
  for (const gravado of gravados) {
    const certo = contratos.get(gravado.contrato);
    const campos = Object.keys(gravado).filter((c) => gravado[c] !== certo?.[c]);
    if (campos.length) diferencas.push(`contrato ${gravado.contrato} difere em ${campos.join(', ')}`);
  }
  return diferencas;
}
