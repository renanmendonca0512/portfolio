-- Grava o lote inteiro de uma vez. O mesmo contrato pode aparecer em vários lotes e
-- arquivos, e os lotes terminam fora de ordem. Por isso quem vale não é quem chegou por
-- último, e sim a atualização mais recente; no empate, o arquivo e a linha de número maior.
--
-- A ordem por contrato também evita impasse: dois lotes com os mesmos contratos travam
-- as linhas sempre na mesma sequência, e um espera o outro em vez de os dois pararem.
insert into contratos as c
       (contrato, cliente, segmento, credito, data_venda, situacao, atualizado_em, arquivo_id, linha)
select distinct on (contrato)
       contrato, cliente, segmento, credito, data_venda, situacao, atualizado_em, $1::int, linha
  from jsonb_to_recordset($2::text::jsonb) as novo(
         linha int, contrato text, cliente text, segmento text, credito numeric,
         data_venda date, situacao text, atualizado_em date)
 order by contrato, atualizado_em desc, linha desc
    on conflict (contrato) do update
   set cliente = excluded.cliente, segmento = excluded.segmento, credito = excluded.credito,
       data_venda = excluded.data_venda, situacao = excluded.situacao,
       atualizado_em = excluded.atualizado_em, arquivo_id = excluded.arquivo_id, linha = excluded.linha
 where (excluded.atualizado_em, excluded.arquivo_id, excluded.linha) > (c.atualizado_em, c.arquivo_id, c.linha)
