import { ErroDeRegra } from './erro.js';

export function painelDoGestor(db) {
  return {
    consultores: db.todos(`
      select c.id, c.nome, c.email, c.ativo, c.limite, c.segmentos, c.dias, c.entra, c.sai,
             count(*) filter (where l.situacao = 'aceito') as em_atendimento,
             count(*) filter (where l.situacao = 'oferecido') as oferecidos,
             count(*) filter (where l.situacao = 'encerrado') as encerrados,
             (select count(*) from decisoes d where d.consultor_id = c.id and d.resposta = 'venceu') as sem_resposta
        from consultores c
        left join leads l on l.consultor_id = c.id
       where c.perfil = 'consultor'
       group by c.id
       order by c.nome`)
      .map((c) => ({ ...c, ativo: Boolean(c.ativo), segmentos: JSON.parse(c.segmentos), dias: JSON.parse(c.dias) })),
    // Esperando primeiro: é onde o gestor pode precisar agir.
    leads: db.todos(`
      select l.id, l.nome, l.segmento, l.origem, l.recebido_em, l.situacao, l.responder_ate, c.nome as consultor
        from leads l
        left join consultores c on c.id = l.consultor_id
       order by l.situacao = 'aguardando' desc, l.recebido_em desc, l.id desc
       limit 60`),
  };
}

export function historico(db, lead) {
  const achado = db.um('select id, nome, telefone, segmento, origem, recebido_em, situacao, apagado_em from leads where id = ?', lead);
  if (!achado) throw new ErroDeRegra('Lead não encontrado.', 404);
  const decisoes = db.todos(`
    select d.id, d.em, d.resposta, d.respondida_em, d.avaliacao, c.nome as consultor, g.nome as feita_por
      from decisoes d
      left join consultores c on c.id = d.consultor_id
      left join consultores g on g.id = d.feita_por
     where d.lead_id = ?
     order by d.id`, lead);
  return { ...achado, decisoes: decisoes.map((d) => ({ ...d, avaliacao: JSON.parse(d.avaliacao) })) };
}

// O telefone só aparece depois do aceite. Antes, a pessoa vê o bastante para decidir, e
// quem passa o lead adiante não fica com o contato.
export const meusLeads = (db, consultor) => db.todos(`
  select id, segmento, origem, recebido_em, situacao, responder_ate,
         case when situacao = 'aceito' then nome end as nome,
         case when situacao = 'aceito' then telefone end as telefone
    from leads
   where consultor_id = ? and situacao in ('oferecido', 'aceito')
   order by situacao desc, recebido_em`, consultor);
