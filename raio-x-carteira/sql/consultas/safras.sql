-- Permanência por safra: das cotas vendidas em cada mês, quantas seguem ativas
-- depois de 1, 2, 3... 12 meses.
-- A célula só aparece quando a safra inteira já completou aquele mês. Por isso a
-- conta parte do último dia do mês de venda, e não da data de cada cota.
with base as (
  select * from cotas_filtradas($1::int, $2::text, $3::date)
),
safras as (
  select safra,
         count(*)::int as vendidas,
         (safra + interval '1 month' - interval '1 day')::date as ultimo_dia,
         min(data_base) as data_base
    from base
   group by safra
)
select to_char(s.safra, 'YYYY-MM')                                        as safra,
       s.vendidas,
       m.mes,
       avg(permaneceu(b.vendida_em, b.cancelada_em, b.data_base, m.mes)::int)::float8
                                                                          as permanencia
  from safras s
 cross join generate_series(1, 12) as m(mes)
  join base b on b.safra = s.safra
 where s.ultimo_dia + make_interval(months => m.mes) <= s.data_base
 group by s.safra, s.vendidas, m.mes
 order by s.safra, m.mes;
