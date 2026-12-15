-- Atraso nas 3 primeiras parcelas antecipa cancelamento?
-- Só entram cotas que chegaram ativas ao 3º mês e já tiveram tempo de completar 12.
-- Quem cancelou antes do 3º mês nem teve as 3 parcelas para atrasar; deixar essas
-- cotas na conta misturaria causa e consequência.
with base as (
  select id, not permaneceu(vendida_em, cancelada_em, data_base, 12) as cancelou
    from cotas_filtradas($1::int, $2::text, $3::date)
   where permaneceu(vendida_em, cancelada_em, data_base, 3)
     and permaneceu(vendida_em, cancelada_em, data_base, 12) is not null
),
atrasos as (
  select b.id, b.cancelou,
         least(count(*) filter (where p.pago_em is null or p.pago_em > p.vence_em), 2)::int
           as parcelas_atrasadas
    from base b
    join parcelas p on p.cota_id = b.id and p.numero <= 3
   group by b.id, b.cancelou
)
select parcelas_atrasadas,
       count(*)::int                        as cotas,
       (count(*) filter (where cancelou))::int as cancelamentos,
       avg(cancelou::int)::float8           as taxa
  from atrasos
 group by parcelas_atrasadas
 order by parcelas_atrasadas;
