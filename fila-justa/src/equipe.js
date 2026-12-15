import { randomBytes } from 'node:crypto';
import { ErroDeRegra } from './erro.js';
import { conferirSenha, gerarHash } from './senhas.js';
import { SEGMENTOS } from './webhook.js';

const MINIMO = 12;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// Confere o cadastro inteiro, venha ele de um formulário ou da soma do que já existe com o que mudou.
export function lerCadastro({ nome, ativo, limite, segmentos, dias, entra, sai }) {
  const opcoes = (lista, validas) => Array.isArray(lista) && lista.length > 0
    && new Set(lista).size === lista.length && lista.every((v) => validas.includes(v));
  if (typeof nome !== 'string' || !nome.trim() || nome.length > 80) throw new ErroDeRegra('Informe o nome, com até 80 letras.');
  if (typeof ativo !== 'boolean') throw new ErroDeRegra('Diga se a pessoa está ativa.');
  if (!Number.isInteger(limite) || limite < 1 || limite > 200) throw new ErroDeRegra('O limite vai de 1 a 200 leads.');
  if (!opcoes(segmentos, SEGMENTOS)) throw new ErroDeRegra('Escolha ao menos um segmento.');
  if (!opcoes(dias, [0, 1, 2, 3, 4, 5, 6])) throw new ErroDeRegra('Escolha ao menos um dia da semana.');
  if (!HORA.test(entra) || !HORA.test(sai) || sai <= entra) throw new ErroDeRegra('A hora de saída precisa ser depois da de entrada.');
  return { nome: nome.trim(), ativo, limite, segmentos, dias: dias.toSorted(), entra, sai };
}

// A senha inicial é sorteada, aparece uma vez para o gestor e só serve para criar a definitiva.
const sortearSenha = () => randomBytes(12).toString('base64url');

export async function cadastrar(db, dados) {
  const c = lerCadastro({ ativo: true, ...dados });
  const email = typeof dados.email === 'string' ? dados.email.trim().toLowerCase() : '';
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroDeRegra('Informe um e-mail válido.');
  const senha = sortearSenha();
  const hash = await gerarHash(senha);
  return db.transacao(() => {
    if (db.um('select 1 from consultores where email = ?', email)) throw new ErroDeRegra('Já existe alguém com este e-mail.', 409);
    const id = db.gravar(
      `insert into consultores (nome, email, senha_hash, senha_provisoria, perfil, ativo, limite, segmentos, dias, entra, sai)
       values (?, ?, ?, 1, 'consultor', ?, ?, ?, ?, ?, ?)`,
      c.nome, email, hash, Number(c.ativo), c.limite, JSON.stringify(c.segmentos), JSON.stringify(c.dias), c.entra, c.sai,
    );
    return { id, email, senha };
  });
}

export async function redefinirSenha(db, consultor) {
  const senha = sortearSenha();
  const hash = await gerarHash(senha);
  return db.transacao(() => {
    const pessoa = db.um("select email from consultores where id = ? and perfil = 'consultor'", consultor);
    if (!pessoa) throw new ErroDeRegra('Consultor não encontrado.', 404);
    db.gravar('update consultores set senha_hash = ?, senha_provisoria = 1 where id = ?', hash, consultor);
    db.gravar('delete from sessoes where consultor_id = ?', consultor);
    return { email: pessoa.email, senha };
  });
}

// Trocar a senha derruba todas as sessões, inclusive a de quem a tenha descoberto.
export async function trocarSenha(db, usuario, atual, nova) {
  if (typeof atual !== 'string' || typeof nova !== 'string' || atual.length > 200 || nova.length > 200) {
    throw new ErroDeRegra('Informe a senha atual e a nova.');
  }
  if (nova.length < MINIMO) throw new ErroDeRegra(`A senha nova precisa de ${MINIMO} letras ou mais.`);
  if (nova === atual) throw new ErroDeRegra('A senha nova precisa ser diferente da atual.');
  const { senha_hash: anterior } = db.um('select senha_hash from consultores where id = ?', usuario);
  if (!await conferirSenha(atual, anterior)) throw new ErroDeRegra('A senha atual não confere.', 403);
  const hash = await gerarHash(nova);
  db.transacao(() => {
    // Se o gestor redefiniu a senha enquanto esta era calculada, vale a dele.
    const { senha_hash: deAgora } = db.um('select senha_hash from consultores where id = ?', usuario);
    if (deAgora !== anterior) throw new ErroDeRegra('A senha mudou durante o pedido. Entre de novo.', 409);
    db.gravar('update consultores set senha_hash = ?, senha_provisoria = 0 where id = ?', hash, usuario);
    db.gravar('delete from sessoes where consultor_id = ?', usuario);
  });
}
