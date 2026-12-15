-- Em que mês de vida as cotas cancelam.
-- Para cada mês: das cotas que começaram o mês ativas, quantas cancelaram nele?
-- Só entram cotas que já tiveram tempo de completar aquele mês.
with meses as (
  select generate_series(1, 12) as mes
),
vida as (
  select m.mes,
         permaneceu(c.vendida_em, c.cancelada_em, c.data_base, m.mes - 1) as comecou_ativa,
         permaneceu(c.vendida_em, c.cancelada_em, c.data_base, m.mes)     as terminou_ativa
    from cotas_filtradas($1::int, $2::text, $3::date) c
   cross join meses m
)
select mes,
       count(*)::int                                    as em_risco,
       (count(*) filter (where not terminou_ativa))::int as cancelamentos,
       avg((not terminou_ativa)::int)::float8           as taxa
  from vida
 where comecou_ativa
   and terminou_ativa is not null
 group by mes
 order by mes;
