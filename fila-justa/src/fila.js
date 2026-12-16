import { lerSql } from './banco.js';
import { lerCadastro } from './equipe.js';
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
      const { escolhido, avaliacao } = avaliar(db.todos(CARGA, { lead: lead.id }), lead, local, minutos);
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
      const anterior = db.um('select id, conteudo_hash, apagado_em from leads where codigo = ?', codigo);
      if (anterior && !anterior.apagado_em && anterior.conteudo_hash !== conteudoHash) {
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
      db.gravar("update leads set situacao = 'encerrado', encerrado_em = ? where id = ?", iso(), lead);
    }),

    // O gestor pode passar por cima da regra, e isso fica registrado no nome dele. Vale também
    // para lead já aceito: é como os clientes de quem saiu da empresa chegam a outra pessoa.
    atribuir: (gestor, lead, consultor) => mudar(() => {
      const achado = db.um("select situacao, consultor_id from leads where id = ? and situacao <> 'encerrado'", lead);
      if (!achado) throw new ErroDeRegra('Este lead não está mais aberto.', 409);
      if (achado.situacao === 'aceito' && achado.consultor_id === consultor) throw new ErroDeRegra('O lead já está com esta pessoa.', 409);
      if (!db.um("select 1 from consultores where id = ? and perfil = 'consultor'", consultor)) {
        throw new ErroDeRegra('Consultor não encontrado.', 404);
      }
      if (achado.situacao === 'oferecido') responder(lead, 'retirado');
      const decisao = anotar(lead, consultor, [], gestor);
      db.gravar("update decisoes set resposta = 'aceitou', respondida_em = ? where id = ?", iso(), decisao);
      db.gravar("update leads set situacao = 'aceito', consultor_id = ?, responder_ate = null where id = ?", consultor, lead);
    }),

    // Só o que veio em `mudancas` é alterado.
    ajustar: (consultor, mudancas) => mudar(() => {
      const atual = db.um("select nome, ativo, limite, segmentos, dias, entra, sai from consultores where id = ? and perfil = 'consultor'", consultor);
      if (!atual) throw new ErroDeRegra('Consultor não encontrado.', 404);
      const c = lerCadastro({
        ...atual, ativo: Boolean(atual.ativo), segmentos: JSON.parse(atual.segmentos), dias: JSON.parse(atual.dias), ...mudancas,
      });
      db.gravar(
        'update consultores set nome = ?, ativo = ?, limite = ?, segmentos = ?, dias = ?, entra = ?, sai = ? where id = ?',
        c.nome, Number(c.ativo), c.limite, JSON.stringify(c.segmentos), JSON.stringify(c.dias), c.entra, c.sai, consultor,
      );
    }),

    // O cliente pediu para apagar os dados dele: vale para tudo o que veio do mesmo telefone.
    apagarCliente: (lead) => mudar(() => {
      const achado = db.um('select telefone from leads where id = ? and apagado_em is null', lead);
      if (!achado) throw new ErroDeRegra('Lead não encontrado, ou já apagado.', 404);
      const todos = db.todos('select id, situacao from leads where telefone = ?', achado.telefone);
      todos.forEach(esquecer);
      return todos.length;
    }),

    // Prazo de guarda. Conta do encerramento ou, se ninguém nunca atendeu, da chegada.
    apagarAntigos: (dias) => mudar(() => {
      const corte = new Date(agora().getTime() - dias * 86_400_000).toISOString();
      const antigos = db.todos(`
        select id, situacao from leads
         where apagado_em is null
           and ((situacao = 'encerrado' and encerrado_em < ?) or (situacao = 'aguardando' and recebido_em < ?))`, corte, corte);
      antigos.forEach(esquecer);
      return antigos.length;
    }),
  };

  // Lead atendido perde nome e telefone, mas continua nas contas da equipe. O que ninguém
  // atendeu sai inteiro.
  function esquecer({ id, situacao }) {
    if (situacao === 'aguardando' || situacao === 'oferecido') {
      db.gravar('delete from leads where id = ?', id);
      return;
    }
    db.gravar(`
      update leads set nome = 'Dados apagados', telefone = '', conteudo_hash = '', apagado_em = ?,
                       situacao = 'encerrado', encerrado_em = coalesce(encerrado_em, ?)
       where id = ?`, iso(), iso(), id);
  }
}
