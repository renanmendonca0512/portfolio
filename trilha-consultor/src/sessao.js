import { createHash, randomBytes } from 'node:crypto';
import { conferirSenha, gerarHash } from './senhas.js';

const HORAS = 8;
const COOKIE = 'trilha_sessao';

// No banco fica só o hash do token: quem ler a tabela não consegue entrar com ele.
const resumir = (token) => createHash('sha256').update(token).digest('hex');

// Usado quando o e-mail não existe, para a resposta demorar o mesmo tempo
// e não revelar quais e-mails têm conta.
const hashFalso = await gerarHash(randomBytes(16).toString('hex'));

export async function entrar(db, email, senha) {
  const usuario = db.um('select id, senha_hash from usuarios where email = ? and saiu_em is null', email.trim().toLowerCase());
  const confere = await conferirSenha(senha, usuario?.senha_hash ?? hashFalso);
  if (!usuario || !confere) return null;

  const token = randomBytes(32).toString('base64url');
  const agora = Date.now();
  db.gravar('delete from sessoes where expira_em < ?', new Date(agora).toISOString());
  db.gravar(
    'insert into sessoes (token_hash, usuario_id, expira_em) values (?, ?, ?)',
    resumir(token), usuario.id, new Date(agora + HORAS * 3_600_000).toISOString(),
  );
  return token;
}

export function sair(db, req) {
  const token = lerCookie(req);
  if (token) db.gravar('delete from sessoes where token_hash = ?', resumir(token));
}

export function usuarioDaSessao(db, req) {
  const token = lerCookie(req);
  if (!token) return null;
  return db.um(
    `select u.id, u.nome, u.perfil, u.senha_provisoria as provisoria, u.unidade_id, un.nome as unidade
       from sessoes s
       join usuarios u on u.id = s.usuario_id
       left join unidades un on un.id = u.unidade_id
      where s.token_hash = ? and s.expira_em > ? and u.saiu_em is null`,
    resumir(token), new Date().toISOString(),
  );
}

export function gravarCookie(res, token, producao) {
  res.cookie(COOKIE, token, { ...opcoes(producao), maxAge: HORAS * 3_600_000 });
}

export function apagarCookie(res, producao) {
  res.clearCookie(COOKIE, opcoes(producao));
}

const opcoes = (producao) => ({ httpOnly: true, sameSite: 'strict', secure: producao, path: '/' });

function lerCookie(req) {
  const par = (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith(`${COOKIE}=`));
  return par?.slice(COOKIE.length + 1) || null;
}
