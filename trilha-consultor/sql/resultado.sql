-- Vendas antes e depois da trilha, de quem fez e de quem não fez.
--
-- Comparar só o "antes e depois" de quem fez engana: se o mercado subiu, todo
-- mundo vendeu mais, com ou sem curso. Por isso cada pessoa que concluiu é
-- comparada com quem não tinha concluído, exatamente nas mesmas datas.
--
-- Cada conclusão vira uma janela, com uma linha por pessoa. A diferença é feita dentro da
-- janela, em src/analise.js: tirar antes a média de cada pessoa misturaria épocas diferentes.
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
  select j.usuario_id as janela, j.dia, j.inicio, j.fim, u.id as pessoa, u.id = j.usuario_id as fez
    from janelas j
    join usuarios u on u.perfil = 'consultor'
   where (u.id = j.usuario_id
          or not exists (select 1 from conclusoes c where c.usuario_id = u.id and c.dia < j.fim))
     -- Quem entrou ou saiu no meio da janela teria dias sem vendas que não são dias fracos.
     and (u.entrou_em is null or u.entrou_em <= j.inicio)
     and (u.saiu_em is null or u.saiu_em >= j.fim)
)
select c.janela, c.pessoa, c.fez,
       (select count(*) from vendas v
         where v.usuario_id = c.pessoa and v.vendida_em >= c.inicio and v.vendida_em < c.dia) as antes,
       (select count(*) from vendas v
         where v.usuario_id = c.pessoa and v.vendida_em >= c.dia and v.vendida_em < c.fim)    as depois
  from comparados c
 order by c.janela, c.fez desc, c.pessoa;
