import { lerSql } from './banco.js';
import { ErroDeRegra } from './erro.js';
import { avaliar, horaDeBrasilia } from './regra.js';

const CARGA = lerSql('carga');

// Tudo o que muda a fila passa por aqui, e cada mudança é uma transação que já começa
// travando a escrita ("begin immediate"). Dois pedidos ao mesmo tempo entram em fila:
// o segundo enxerga o que o primeiro fez.
export function criarFila(db, { minutos = 5, agora = () => new Date() } = {}) {
  const iso = () => agora().toISOString();

  function distribuirSemTransacao() {
    for (const lead of db.todos("select id from leads where situacao = 'oferecido' and responder_ate <= ?", iso())) {
      responder(lead.id, 'venceu');
      soltar(lead.id);
    }
    const local = horaDeBrasilia(agora());
    // Quem chegou primeiro escolhe primeiro.
    for (const lead of db.todos("select id, segmento from leads where situacao = 'aguardando' order by recebido_em, id")) {
      const { escolhido, avaliacao } = avaliar(db.todos(CARGA, { lead: lead.id }), lead, local);
      if (escolhido) oferecer(lead.id, escolhido, avaliacao);
      else anotarEspera(lead.id, avaliacao);
    }
  }

  function oferecer(lead, consultor, avaliacao) {
    anotar(lead, consultor, avaliacao);
    db.gravar(
      "update leads set situacao = 'oferecido', consultor_id = ?, responder_ate = ? where id = ?",
      consultor, new Date(agora().getTime() + minutos * 60_000).toISOString(), lead,
    );
  }

  const anotar = (lead, consultor, avaliacao, feitaPor = null) => db.gravar(
    'insert into decisoes (lead_id, em, consultor_id, feita_por, avaliacao) values (?, ?, ?, ?, ?)',
    lead, iso(), consultor, feitaPor, JSON.stringify(avaliacao),
  );

  // A fila tenta de novo a todo momento. Só vira registro novo se algum motivo mudou.
  function anotarEspera(lead, avaliacao) {
    const ultima = db.um('select consultor_id, avaliacao from decisoes where lead_id = ? order by id desc limit 1', lead);
    const motivos = (lista) => JSON.stringify(lista.map((c) => [c.id, c.motivos]));
    if (ultima && !ultima.consultor_id && motivos(JSON.parse(ultima.avaliacao)) === motivos(avaliacao)) return;
    anotar(lead, null, avaliacao);
  }

  const responder = (lead, resposta) => db.gravar(
    'update decisoes set resposta = ?, respondida_em = ? where lead_id = ? and consultor_id is not null and resposta is null',
    resposta, iso(), lead,
  );
  const soltar = (lead) => db.gravar(
    "update leads set situacao = 'aguardando', consultor_id = null, responder_ate = null where id = ?", lead,
  );

  // Faz a mudança e já redistribui: um lead encerrado abre vaga para o que esperava.
  const mudar = (fazer) => db.transacao(() => {
    const resultado = fazer();
    distribuirSemTransacao();
    return resultado;
  });

  function meuLead(consultor, lead, situacao) {
    const achado = db.um('select id from leads where id = ? and consultor_id = ? and situacao = ?', lead, consultor, situacao);
    if (!achado) throw new ErroDeRegra('Este lead não está mais com você.', 409);
  }

  return {
    distribuir: () => db.transacao(distribuirSemTransacao),

    receber: ({ codigo, conteudoHash, nome, telefone, segmento, origem }) => mudar(() => {
      const anterior = db.um('select id, conteudo_hash from leads where codigo = ?', codigo);
      if (anterior && anterior.conteudo_hash !== conteudoHash) {
        throw new ErroDeRegra('Este código já foi usado com outro conteúdo.', 409);
      }
      if (anterior) return { id: anterior.id, repetido: true };
      const id = db.gravar(
        'insert into leads (codigo, conteudo_hash, nome, telefone, segmento, origem, recebido_em) values (?, ?, ?, ?, ?, ?, ?)',
        codigo, conteudoHash, nome, telefone, segmento, origem, iso(),
      );
      return { id, repetido: false };
    }),

    aceitar: (consultor, lead) => mudar(() => {
      const oferta = db.um(
        "select id from leads where id = ? and consultor_id = ? and situacao = 'oferecido' and responder_ate > ?",
        lead, consultor, iso(),
      );
      if (!oferta) throw new ErroDeRegra('O prazo venceu ou o lead já passou para outra pessoa.', 409);
      responder(lead, 'aceitou');
      db.gravar("update leads set situacao = 'aceito', responder_ate = null where id = ?", lead);
    }),

    passar: (consultor, lead) => mudar(() => {
      meuLead(consultor, lead, 'oferecido');
      responder(lead, 'passou');
      soltar(lead);
    }),

    encerrar: (consultor, lead) => mudar(() => {
      meuLead(consultor, lead, 'aceito');
      db.gravar("update leads set situacao = 'encerrado' where id = ?", lead);
    }),

    // O gestor pode passar por cima da regra, e isso fica registrado no nome dele.
    atribuir: (gestor, lead, consultor) => mudar(() => {
      const achado = db.um("select situacao from leads where id = ? and situacao in ('aguardando', 'oferecido')", lead);
      if (!achado) throw new ErroDeRegra('Só dá para atribuir um lead que ainda não foi aceito.', 409);
      if (!db.um("select 1 from consultores where id = ? and perfil = 'consultor'", consultor)) {
        throw new ErroDeRegra('Consultor não encontrado.', 404);
      }
      if (achado.situacao === 'oferecido') responder(lead, 'retirado');
      const decisao = anotar(lead, consultor, [], gestor);
      db.gravar("update decisoes set resposta = 'aceitou', respondida_em = ? where id = ?", iso(), decisao);
      db.gravar("update leads set situacao = 'aceito', consultor_id = ?, responder_ate = null where id = ?", consultor, lead);
    }),

    ajustar: (consultor, { ativo, limite }) => mudar(() => {
      if (typeof ativo !== 'boolean' || !Number.isInteger(limite) || limite < 1 || limite > 200) {
        throw new ErroDeRegra('O limite vai de 1 a 200 leads.');
      }
      if (!db.um("select 1 from consultores where id = ? and perfil = 'consultor'", consultor)) {
        throw new ErroDeRegra('Consultor não encontrado.', 404);
      }
      db.gravar('update consultores set ativo = ?, limite = ? where id = ?', Number(ativo), limite, consultor);
    }),
  };
}
