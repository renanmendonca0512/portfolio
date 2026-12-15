import { ErroDeRegra } from './erro.js';

// O que o admin faz: escrever, corrigir e publicar trilhas.

export const listarParaEdicao = (db) =>
  db.todos('select id, titulo, publicada_em from trilhas order by publicada_em is not null, id');

export function abrirParaEdicao(db, id) {
  const trilha = db.um('select id, titulo, descricao, publicada_em from trilhas where id = ?', id);
  if (!trilha) throw new ErroDeRegra('Trilha não encontrada.', 404);
  return {
    ...trilha,
    aulas: db.todos('select titulo, texto from aulas where trilha_id = ? order by ordem', id),
    questoes: db.todos('select id, enunciado, explicacao from questoes where trilha_id = ? order by ordem', id)
      .map(({ id: questao, ...q }) => {
        const alternativas = db.todos('select texto, correta from alternativas where questao_id = ? order by id', questao);
        return { ...q, alternativas: alternativas.map((a) => a.texto), correta: alternativas.findIndex((a) => a.correta) };
      }),
  };
}

// Salva o rascunho inteiro de uma vez. Sem id, cria.
export function salvarRascunho(db, id, entrada) {
  const trilha = conferirFormato(entrada);
  return db.transacao(() => {
    if (id === null) {
      id = db.gravar('insert into trilhas (titulo, descricao) values (?, ?)', trilha.titulo, trilha.descricao);
    } else {
      exigirRascunho(db, id);
      db.gravar('update trilhas set titulo = ?, descricao = ? where id = ?', trilha.titulo, trilha.descricao, id);
      db.gravar('delete from aulas where trilha_id = ?', id);
      db.gravar('delete from questoes where trilha_id = ?', id);
    }
    trilha.aulas.forEach((a, i) =>
      db.gravar('insert into aulas (trilha_id, ordem, titulo, texto) values (?, ?, ?, ?)', id, i + 1, a.titulo, a.texto));
    trilha.questoes.forEach((q, i) => {
      const questao = db.gravar(
        'insert into questoes (trilha_id, ordem, enunciado, explicacao) values (?, ?, ?, ?)',
        id, i + 1, q.enunciado, q.explicacao,
      );
      q.alternativas.forEach((texto, j) =>
        db.gravar('insert into alternativas (questao_id, texto, correta) values (?, ?, ?)', questao, texto, Number(j === q.correta)));
    });
    return id;
  });
}

export function publicar(db, id, agora = new Date()) {
  exigirRascunho(db, id);
  const { aulas, questoes } = abrirParaEdicao(db, id);
  if (!aulas.length || !questoes.length) throw new ErroDeRegra('Para publicar, a trilha precisa de aula e de questão.');
  db.gravar('update trilhas set publicada_em = ? where id = ?', agora.toISOString(), id);
}

export function excluirRascunho(db, id) {
  exigirRascunho(db, id);
  db.gravar('delete from trilhas where id = ?', id);
}

function exigirRascunho(db, id) {
  const trilha = db.um('select publicada_em from trilhas where id = ?', id);
  if (!trilha) throw new ErroDeRegra('Trilha não encontrada.', 404);
  if (trilha.publicada_em) {
    throw new ErroDeRegra('Trilha publicada não muda, para as notas continuarem comparáveis. Crie uma nova.', 409);
  }
}

function conferirFormato({ titulo, descricao, aulas, questoes } = {}) {
  return {
    titulo: texto(titulo, 'Título da trilha', 100),
    descricao: texto(descricao, 'Descrição', 300),
    aulas: lista(aulas, 'Aulas', 0, 30).map((a, i) => ({
      titulo: texto(a?.titulo, `Título da aula ${i + 1}`, 100),
      texto: texto(a?.texto, `Texto da aula ${i + 1}`, 10_000),
    })),
    questoes: lista(questoes, 'Questões', 0, 30).map((q, i) => {
      const alternativas = lista(q?.alternativas, `Alternativas da questão ${i + 1}`, 2, 6)
        .map((a) => texto(a, `Alternativa da questão ${i + 1}`, 300));
      if (new Set(alternativas).size !== alternativas.length) throw new ErroDeRegra(`A questão ${i + 1} tem alternativas repetidas.`);
      if (!Number.isInteger(q.correta) || !alternativas[q.correta]) {
        throw new ErroDeRegra(`Marque a alternativa certa da questão ${i + 1}.`);
      }
      return {
        enunciado: texto(q.enunciado, `Enunciado da questão ${i + 1}`, 500),
        explicacao: texto(q.explicacao, `Explicação da questão ${i + 1}`, 500),
        alternativas,
        correta: q.correta,
      };
    }),
  };
}

function texto(valor, campo, maximo) {
  const limpo = typeof valor === 'string' ? valor.trim() : '';
  if (!limpo) throw new ErroDeRegra(`Preencha: ${campo}.`);
  if (limpo.length > maximo) throw new ErroDeRegra(`${campo} passou de ${maximo} caracteres.`);
  return limpo;
}

function lista(valor, campo, minimo, maximo) {
  if (!Array.isArray(valor) || valor.length < minimo || valor.length > maximo) {
    throw new ErroDeRegra(`${campo}: use de ${minimo} a ${maximo}.`);
  }
  return valor;
}
