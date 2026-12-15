-- Situação de cada consultor em cada trilha publicada.
-- :unidade nulo traz todas (admin).
select u.id as usuario_id, u.nome, un.nome as unidade,
       t.id as trilha_id,
       (select count(*) from aulas a where a.trilha_id = t.id) as aulas,
       (select count(*) from aulas_lidas l join aulas a on a.id = l.aula_id
         where a.trilha_id = t.id and l.usuario_id = u.id)     as lidas,
       count(te.id)                                            as tentativas,
       min(case when te.aprovado = 1 then date(te.em) end)     as concluida_em
  from usuarios u
  join unidades un on un.id = u.unidade_id
 cross join trilhas t
  left join tentativas te on te.usuario_id = u.id and te.trilha_id = t.id
 where u.perfil = 'consultor'
   and u.saiu_em is null
   and t.publicada_em is not null
   and (:unidade is null or u.unidade_id = :unidade)
 group by u.id, t.id
 order by un.nome, u.nome, t.id;
