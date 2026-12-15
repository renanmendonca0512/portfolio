-- Onde a equipe erra: mostra o que a aula não ensinou bem.
-- Conta só a primeira tentativa de cada pessoa. Nas seguintes ela já viu a prova,
-- e a taxa de acerto sobe sem que o assunto tenha ficado mais claro.
with primeiras as (
  select id, row_number() over (partition by usuario_id, trilha_id order by em, id) as vez
    from tentativas
),
erros as (
  select r.questao_id, a.correta, a.texto,
         u.unidade_id
    from respostas r
    join primeiras p    on p.id = r.tentativa_id and p.vez = 1
    join tentativas te  on te.id = r.tentativa_id
    join usuarios u     on u.id = te.usuario_id
    join alternativas a on a.id = r.alternativa_id
   where :unidade is null or u.unidade_id = :unidade
),
erro_mais_comum as (
  select questao_id, texto, count(*) as vezes,
         row_number() over (partition by questao_id order by count(*) desc, texto) as posicao
    from erros
   where correta = 0
   group by questao_id, texto
)
select t.titulo as trilha, q.enunciado,
       count(*)           as respostas,
       sum(e.correta = 0) as erros,
       m.texto            as erro_comum,
       m.vezes            as erro_comum_vezes
  from erros e
  join questoes q on q.id = e.questao_id
  join trilhas t  on t.id = q.trilha_id
  left join erro_mais_comum m on m.questao_id = q.id and m.posicao = 1
 group by q.id
having erros > 0
 order by 1.0 * erros / count(*) desc, q.id
 limit 5;
