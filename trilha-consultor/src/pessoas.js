import { randomBytes } from 'node:crypto';
import { lerData } from './datas.js';
import { ErroDeRegra } from './erro.js';
import { conferirSenha, gerarHash } from './senhas.js';

const MINIMO = 12;

export const listarPessoas = (db) => ({
  pessoas: db.todos(`
    select u.id, u.nome, u.email, u.perfil, un.nome as unidade, u.entrou_em, u.saiu_em
      from usuarios u left join unidades un on un.id = u.unidade_id
     order by u.saiu_em is not null, u.nome`),
  unidades: db.todos('select nome from unidades order by nome').map((u) => u.nome),
});

// A senha inicial é sorteada, aparece uma vez para o admin e só serve para criar a definitiva.
const sortearSenha = () => randomBytes(12).toString('base64url');

export async function cadastrar(db, dados) {
  const nome = texto(dados?.nome, 'o nome');
  const email = texto(dados.email, 'o e-mail', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroDeRegra('Informe um e-mail válido.');
  if (!['consultor', 'gestor', 'admin'].includes(dados.perfil)) throw new ErroDeRegra('Escolha o perfil.');
  const unidade = dados.perfil === 'admin' ? null : texto(dados.unidade, 'a unidade');
  const entrou = dataOuNada(dados.entrou_em, 'de entrada');

  const senha = sortearSenha();
  const hash = await gerarHash(senha);
  return db.transacao(() => {
    if (db.um('select 1 from usuarios where email = ?', email)) throw new ErroDeRegra('Já existe alguém com este e-mail.', 409);
    const id = db.gravar(
      'insert into usuarios (nome, email, senha_hash, senha_provisoria, perfil, unidade_id, entrou_em) values (?, ?, ?, 1, ?, ?, ?)',
      nome, email, hash, dados.perfil, unidade && idDaUnidade(db, unidade), entrou,
    );
    return { id, email, senha };
  });
}

// O perfil não muda: quem passa de consultor a gestor deixaria as próprias vendas sem dono na conta.
export function editar(db, quem, id, dados) {
  const nome = texto(dados?.nome, 'o nome');
  const entrou = dataOuNada(dados.entrou_em, 'de entrada');
  const saiu = dataOuNada(dados.saiu_em, 'de saída');
  if (entrou && saiu && saiu < entrou) throw new ErroDeRegra('A saída não pode ser antes da entrada.');
  if (saiu && id === quem) throw new ErroDeRegra('Você não pode encerrar o próprio acesso.');
  db.transacao(() => {
    const { perfil } = exigirPessoa(db, id);
    const unidade = perfil === 'admin' ? null : idDaUnidade(db, texto(dados.unidade, 'a unidade'));
    db.gravar('update usuarios set nome = ?, unidade_id = ?, entrou_em = ?, saiu_em = ? where id = ?', nome, unidade, entrou, saiu, id);
    if (saiu) db.gravar('delete from sessoes where usuario_id = ?', id);
  });
}

export async function redefinirSenha(db, id) {
  const senha = sortearSenha();
  const hash = await gerarHash(senha);
  return db.transacao(() => {
    const { email } = exigirPessoa(db, id);
    db.gravar('update usuarios set senha_hash = ?, senha_provisoria = 1 where id = ?', hash, id);
    db.gravar('delete from sessoes where usuario_id = ?', id);
    return { email, senha };
  });
}

// Trocar a senha derruba todas as sessões, inclusive a de quem a tenha descoberto.
export async function trocarSenha(db, usuario, atual, nova) {
  if (typeof atual !== 'string' || typeof nova !== 'string' || atual.length > 200 || nova.length > 200) {
    throw new ErroDeRegra('Informe a senha atual e a nova.');
  }
  if (nova.length < MINIMO) throw new ErroDeRegra(`A senha nova precisa de ${MINIMO} letras ou mais.`);
  if (nova === atual) throw new ErroDeRegra('A senha nova precisa ser diferente da atual.');
  const { senha_hash: anterior } = db.um('select senha_hash from usuarios where id = ?', usuario);
  if (!await conferirSenha(atual, anterior)) throw new ErroDeRegra('A senha atual não confere.', 403);
  const hash = await gerarHash(nova);
  db.transacao(() => {
    // Se o admin redefiniu a senha enquanto esta era calculada, vale a dele.
    if (db.um('select senha_hash from usuarios where id = ?', usuario).senha_hash !== anterior) {
      throw new ErroDeRegra('A senha mudou durante o pedido. Entre de novo.', 409);
    }
    db.gravar('update usuarios set senha_hash = ?, senha_provisoria = 0 where id = ?', hash, usuario);
    db.gravar('delete from sessoes where usuario_id = ?', usuario);
  });
}

function exigirPessoa(db, id) {
  const pessoa = db.um('select email, perfil from usuarios where id = ?', id);
  if (!pessoa) throw new ErroDeRegra('Pessoa não encontrada.', 404);
  return pessoa;
}

// "norte" e "Norte" são a mesma unidade.
function idDaUnidade(db, nome) {
  const igual = db.todos('select id, nome from unidades').find((u) => u.nome.toLowerCase() === nome.toLowerCase());
  return igual?.id ?? db.gravar('insert into unidades (nome) values (?)', nome);
}

function texto(valor, oque, maximo = 80) {
  if (typeof valor !== 'string' || !valor.trim() || valor.length > maximo) throw new ErroDeRegra(`Informe ${oque}, com até ${maximo} letras.`);
  return valor.trim();
}

function dataOuNada(valor, qual) {
  if (valor === undefined || valor === null || valor === '') return null;
  const data = typeof valor === 'string' ? lerData(valor) : null;
  if (!data) throw new ErroDeRegra(`A data ${qual} não existe no calendário.`);
  return data;
}
