-- A foto da equipe no instante da decisão, em relação a um lead.
select c.id, c.nome, c.ativo, c.limite, c.segmentos, c.dias, c.entra, c.sai,
       -- Lead oferecido também conta. Senão, dez leads de uma vez iriam para a mesma pessoa.
       (select count(*) from leads l
         where l.consultor_id = c.id and l.situacao in ('oferecido', 'aceito')) as abertos,
       (select max(d.em) from decisoes d where d.consultor_id = c.id) as ultimo_lead,
       (select count(*) from decisoes d
         where d.lead_id = :lead and d.consultor_id = c.id and d.resposta = 'passou') as passou,
       (select count(*) from decisoes d
         where d.lead_id = :lead and d.consultor_id = c.id and d.resposta = 'venceu') as venceu,
       -- Quem já atendeu este telefone conhece o cliente. Um pedido dele ainda em oferta também
       -- conta: senão, quem preenche dois formulários seguidos receberia ligação de duas pessoas.
       exists (select 1 from leads novo
                 join leads l on l.telefone = novo.telefone and l.id <> novo.id
                where novo.id = :lead and l.consultor_id = c.id and l.situacao <> 'aguardando') as conhece
  from consultores c
 where c.perfil = 'consultor'
 order by c.id
