-- Lista de cotas canceladas, para conferir os gráficos contrato a contrato.
-- $4 consultor e $5 safra exata são opcionais. $6 limita as linhas (nulo = todas);
-- `total` conta todas, mesmo quando a lista vem cortada.
select contrato, consultor, unidade, segmento,
       credito::float8                          as credito,
       to_char(vendida_em, 'YYYY-MM-DD')        as vendida_em,
       to_char(cancelada_em, 'YYYY-MM-DD')      as cancelada_em,
       mes_de_vida(vendida_em, cancelada_em)    as mes_de_vida,
       (count(*) over ())::int                  as total
  from cotas_filtradas($1::int, $2::text, $3::date)
 where cancelada_em is not null
   and ($4::int  is null or consultor_id = $4)
   and ($5::date is null or safra = $5)
 order by cancelada_em desc, contrato
 limit $6::int;
