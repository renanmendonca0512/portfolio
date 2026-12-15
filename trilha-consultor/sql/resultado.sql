-- Vendas antes e depois da trilha, de quem fez e de quem não fez.
--
-- Comparar só o "antes e depois" de quem fez engana: se o mercado subiu, todo
-- mundo vendeu mais, com ou sem curso. Por isso cada pessoa que concluiu é
-- comparada com quem não tinha concluído, exatamente nas mesmas datas.
--
-- Parâmetros: :trilha e :dias (tamanho da janela antes e depois).
with conclusoes as (
  select usuario_id, min(date(em)) as dia
    from tentativas
   where trilha_id = :trilha and aprovado = 1
   group by usuario_id
),
-- Só entra quem tem as duas janelas inteiras dentro do período com vendas.
janelas as (
  select c.usuario_id, c.dia,
         date(c.dia, '-' || :dias || ' days') as inicio,
         date(c.dia, '+' || :dias || ' days') as fim
    from conclusoes c
   cross join cobertura p
   where date(c.dia, '-' || :dias || ' days') >= p.desde
     and date(c.dia, '+' || :dias || ' days') <= date(p.ate, '+1 day')
),
comparados as (
  select j.dia, j.inicio, j.fim, u.id as pessoa, u.id = j.usuario_id as fez
    from janelas j
    join usuarios u on u.perfil = 'consultor'
   where (u.id = j.usuario_id
          or not exists (select 1 from conclusoes c where c.usuario_id = u.id and c.dia < j.fim))
     -- Quem entrou ou saiu no meio da janela teria dias sem vendas que não são dias fracos.
     and (u.entrou_em is null or u.entrou_em <= j.inicio)
     and (u.saiu_em is null or u.saiu_em >= j.fim)
),
contagem as (
  select c.pessoa, c.fez,
         (select count(*) from vendas v
           where v.usuario_id = c.pessoa and v.vendida_em >= c.inicio and v.vendida_em < c.dia) as antes,
         (select count(*) from vendas v
           where v.usuario_id = c.pessoa and v.vendida_em >= c.dia and v.vendida_em < c.fim)    as depois
    from comparados c
)
-- Quem não fez aparece em várias janelas; a média deixa uma linha por pessoa.
select pessoa, fez, avg(antes) as antes, avg(depois) as depois
  from contagem
 group by pessoa, fez
 order by fez desc, pessoa;
