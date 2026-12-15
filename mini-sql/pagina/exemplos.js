export const EXEMPLOS = [
  ['Vendas por segmento', `select segmento,
       count(*) as cotas,
       sum(credito) as total
from vendas
group by segmento
order by total desc`],
  ['Unidades e suas metas', `select c.unidade,
       count(v.contrato) as cotas,
       round(sum(v.credito) / m.meta * 100, 1) as pct_da_meta
from vendas v
join consultores c on c.id = v.consultor_id
join metas m on m.unidade = c.unidade
where v.vendida_em >= '2026-01-01'
group by c.unidade, m.meta
order by pct_da_meta desc`],
  ['Quem mais perde cotas', `select c.nome,
       count(*) as vendidas,
       count(v.cancelada_em) as canceladas,
       round(count(v.cancelada_em) / count(*) * 100, 1) as pct
from vendas v
join consultores c on c.id = v.consultor_id
group by c.nome
having count(*) >= 20
order by pct desc
limit 10`],
  ['Sem vender serviços em novembro', `-- Os filtros de v ficam no ON, não no WHERE.
-- No WHERE, eles eliminariam justamente quem não vendeu.
select c.nome, c.unidade
from consultores c
left join vendas v
  on v.consultor_id = c.id
 and v.segmento = 'servicos'
 and v.vendida_em >= '2026-11-01'
where v.contrato is null
order by c.nome`],
  ['Cancelamento por faixa', `select case
         when credito < 50000 then '1. até 50 mil'
         when credito < 200000 then '2. de 50 a 200 mil'
         else '3. acima de 200 mil'
       end as faixa,
       count(*) as cotas,
       count(cancelada_em) as canceladas
from vendas
group by faixa
order by faixa`],
  ['Os 3 que mais vendem em cada unidade', `-- O WITH dá nome a uma consulta. O OVER numera sem juntar linhas.
with por_pessoa as (
  select c.unidade, c.nome, sum(v.credito) as total
  from vendas v
  join consultores c on c.id = v.consultor_id
  group by c.unidade, c.nome
),
posicoes as (
  select unidade, nome, total,
         rank() over (partition by unidade order by total desc) as posicao
  from por_pessoa
)
select unidade, posicao, nome, total
from posicoes
where posicao <= 3
order by unidade, posicao`],
  ['Mês a mês, com acumulado', `with meses as (
  select substr(vendida_em, 1, 7) as mes, sum(credito) as total
  from vendas
  group by mes
)
select mes, total,
       total - lag(total) over (order by mes) as diferenca,
       sum(total) over (order by mes) as acumulado
from meses
order by mes`],
  ['Um erro, para ver o aviso', `select nome, unidad
from consultores
where unidade = 'Norte'`],
];
