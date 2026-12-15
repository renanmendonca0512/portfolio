import { ErroDeRegra } from './erro.js';

// O que o consultor faz: ler as aulas, responder o quiz, concluir a trilha.

export const NOTA_MINIMA = 0.7;
export const TENTATIVAS_POR_DIA = 3;

export function listarTrilhas(db, usuarioId) {
  return db.todos(
    `select t.id, t.titulo, t.descricao,
            (select count(*) from aulas where trilha_id = t.id)    as aulas,
            (select count(*) from questoes where trilha_id = t.id) as questoes,
            (select count(*) from aulas_lidas l join aulas a on a.id = l.aula_id
              where a.trilha_id = t.id and l.usuario_id = ?1)      as lidas,
            (select min(date(em)) from tentativas
              where trilha_id = t.id and usuario_id = ?1 and aprovado = 1) as concluida_em
       from trilhas t
      where t.publicada_em is not null
      order by t.id`,
    usuarioId,
  );
}

// As alternativas saem sem dizer qual é a certa e em ordem sorteada.
export function abrirTrilha(db, usuarioId, trilhaId) {
  const trilha = buscarPublicada(db, trilhaId);
  const aulas = db.todos(
    `select a.id, a.titulo, a.texto, l.em is not null as lida
       from aulas a left join aulas_lidas l on l.aula_id = a.id and l.usuario_id = ?
      where a.trilha_id = ? order by a.ordem`,
    usuarioId, trilhaId,
  );
  const tentativas = db.todos(
    'select acertos, total, aprovado, em from tentativas where usuario_id = ? and trilha_id = ? order by em desc, id desc',
    usuarioId, trilhaId,
  );
  const leuTudo = aulas.every((a) => a.lida);
  return { ...trilha, aulas, tentativas, nota_minima: NOTA_MINIMA, quiz: leuTudo ? montarQuiz(db, trilhaId) : null };
}

function montarQuiz(db, trilhaId) {
  const alternativas = db.todos(
    `select a.id, a.questao_id, a.texto
       from alternativas a join questoes q on q.id = a.questao_id
      where q.trilha_id = ? order by random()`,
    trilhaId,
  );
  return db.todos('select id, enunciado from questoes where trilha_id = ? order by ordem', trilhaId).map((q) => ({
    ...q,
    alternativas: alternativas.filter((a) => a.questao_id === q.id).map(({ id, texto }) => ({ id, texto })),
  }));
}

export function marcarLida(db, usuarioId, aulaId, agora = new Date()) {
  const aula = db.um(
    'select a.id from aulas a join trilhas t on t.id = a.trilha_id where a.id = ? and t.publicada_em is not null',
    aulaId,
  );
  if (!aula) throw new ErroDeRegra('Aula não encontrada.', 404);
  db.gravar('insert or ignore into aulas_lidas (usuario_id, aula_id, em) values (?, ?, ?)', usuarioId, aulaId, agora.toISOString());
}

// respostas: [{ questao, alternativa }]
// Tudo na mesma transação: dois cliques rápidos não furam o limite do dia.
export function responderQuiz(db, usuarioId, trilhaId, respostas, agora = new Date()) {
  return db.transacao(() => {
    const trilha = abrirTrilha(db, usuarioId, trilhaId);
    if (!trilha.quiz) throw new ErroDeRegra('Leia todas as aulas antes de responder.', 409);
    if (trilha.tentativas.some((t) => t.aprovado)) throw new ErroDeRegra('Você já concluiu esta trilha.', 409);

    const ontem = new Date(agora.getTime() - 86_400_000).toISOString();
    if (trilha.tentativas.filter((t) => t.em > ontem).length >= TENTATIVAS_POR_DIA) {
      throw new ErroDeRegra(`São ${TENTATIVAS_POR_DIA} tentativas por dia. Releia as aulas e volte amanhã.`, 429);
    }
    conferirRespostas(trilha.quiz, respostas);
    return registrarTentativa(db, usuarioId, trilhaId, respostas, agora);
  });
}

function conferirRespostas(quiz, respostas) {
  const completas = respostas.length === quiz.length && quiz.every((q) => {
    const dadas = respostas.filter((r) => r.questao === q.id);
    return dadas.length === 1 && q.alternativas.some((a) => a.id === dadas[0].alternativa);
  });
  if (!completas) throw new ErroDeRegra('Responda todas as questões, uma alternativa em cada.');
}

export function registrarTentativa(db, usuarioId, trilhaId, respostas, agora) {
  const correcao = respostas.map(({ questao, alternativa }) => ({
    questao,
    alternativa,
    ...db.um(
      'select a.correta, q.explicacao from alternativas a join questoes q on q.id = a.questao_id where a.id = ?',
      alternativa,
    ),
  }));
  const acertos = correcao.filter((r) => r.correta).length;
  const total = correcao.length;
  const aprovado = acertos / total >= NOTA_MINIMA;

  const tentativa = db.gravar(
    'insert into tentativas (usuario_id, trilha_id, acertos, total, aprovado, em) values (?, ?, ?, ?, ?, ?)',
    usuarioId, trilhaId, acertos, total, Number(aprovado), agora.toISOString(),
  );
  for (const { questao, alternativa } of correcao) {
    db.gravar('insert into respostas (tentativa_id, questao_id, alternativa_id) values (?, ?, ?)', tentativa, questao, alternativa);
  }

  // A explicação entrega a resposta. Quem ainda vai tentar de novo só sabe o que errou.
  return {
    acertos, total, aprovado,
    questoes: correcao.map(({ questao, correta, explicacao }) => ({
      questao, acertou: Boolean(correta), ...(aprovado && { explicacao }),
    })),
  };
}

function buscarPublicada(db, id) {
  const trilha = db.um('select id, titulo, descricao from trilhas where id = ? and publicada_em is not null', id);
  if (!trilha) throw new ErroDeRegra('Trilha não encontrada.', 404);
  return trilha;
}
