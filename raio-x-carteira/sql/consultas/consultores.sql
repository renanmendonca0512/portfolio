-- Cancelamento até o 6º mês, por consultor.
-- Taxa sozinha engana: 1 cancelamento em 2 vendas dá 50%. Por isso vem junto o
-- intervalo de Wilson (95%), e só é destacado quem tem o intervalo inteiro fora
-- da média do recorte.
with base as (
  select consultor_id, consultor, unidade, credito,
         not permaneceu(vendida_em, cancelada_em, data_base, 6) as cancelou
    from cotas_filtradas($1::int, $2::text, $3::date)
),
media as (
  select avg(cancelou::int)::float8 as taxa from base
),
por_consultor as (
  select consultor_id, consultor, unidade,
         count(cancelou)::float8                                     as n,
         (count(*) filter (where cancelou))::int                     as cancelamentos,
         avg(cancelou::int)::float8                                  as taxa,
         coalesce(sum(credito) filter (where cancelou), 0)::float8   as credito_cancelado
    from base
   group by consultor_id, consultor, unidade
  having count(cancelou) > 0
),
wilson as (
  select *,
         (taxa + z2 / (2 * n)) / (1 + z2 / n)                                        as centro,
         sqrt(z2) * sqrt(taxa * (1 - taxa) / n + z2 / (4 * n * n)) / (1 + z2 / n)     as margem
    from por_consultor
   cross join (select 1.96 * 1.96 as z2) z
)
select w.consultor_id, w.consultor, w.unidade,
       w.n::int                                  as vendas,
       w.cancelamentos, w.taxa, w.credito_cancelado,
       greatest(w.centro - w.margem, 0)::float8  as minimo,
       least(w.centro + w.margem, 1)::float8     as maximo,
       m.taxa                                    as media,
       case
         when w.n < 20                       then 'poucas_vendas'
         when w.centro - w.margem > m.taxa   then 'acima'
         when w.centro + w.margem < m.taxa   then 'abaixo'
         else 'na_media'
       end                                       as situacao
  from wilson w
 cross join media m
 order by w.taxa desc, w.n desc;
