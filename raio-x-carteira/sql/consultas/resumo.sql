-- Números do topo. Parâmetros: $1 unidade, $2 segmento, $3 safra inicial.
select count(*)::int                                             as vendidas,
       count(cancelada_em)::int                                  as canceladas,
       coalesce(sum(credito), 0)::float8                         as credito_vendido,
       coalesce(sum(credito) filter (where cancelada_em is not null), 0)::float8
                                                                 as credito_cancelado,
       avg(permaneceu(vendida_em, cancelada_em, data_base, 6)::int)::float8
                                                                 as permanencia_6,
       count(permaneceu(vendida_em, cancelada_em, data_base, 6))::int
                                                                 as base_6,
       avg(permaneceu(vendida_em, cancelada_em, data_base, 12)::int)::float8
                                                                 as permanencia_12,
       count(permaneceu(vendida_em, cancelada_em, data_base, 12))::int
                                                                 as base_12
  from cotas_filtradas($1::int, $2::text, $3::date);
