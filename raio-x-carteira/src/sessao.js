import { createHash, randomBytes } from 'node:crypto';
import { conferirSenha, gerarHash } from './senhas.js';

const HORAS = 8;
const COOKIE = 'sessao';

// No banco fica só o hash do token: quem ler a tabela não consegue entrar com ele.
const resumir = (token) => createHash('sha256').update(token).digest('hex');

// Usado quando o e-mail não existe, para a resposta demorar o mesmo tempo
// e não revelar quais e-mails têm conta.
const hashFalso = await gerarHash(randomBytes(16).toString('hex'));

export async function entrar(banco, email, senha) {
  const [usuario] = await banco.consultar('select id, senha_hash from usuarios where email = $1', [
    email.trim().toLowerCase(),
  ]);
  const confere = await conferirSenha(senha, usuario?.senha_hash ?? hashFalso);
  if (!usuario || !confere) return null;

  const token = randomBytes(32).toString('base64url');
  await banco.consultar('delete from sessoes where expira_em < now()');
  await banco.consultar(
    'insert into sessoes (token_hash, usuario_id, expira_em) values ($1, $2, now() + make_interval(hours => $3::int))',
    [resumir(token), usuario.id, HORAS],
  );
  return token;
}

export async function sair(banco, req) {
  const token = lerCookie(req);
  if (token) await banco.consultar('delete from sessoes where token_hash = $1', [resumir(token)]);
}

export async function usuarioDaSessao(banco, req) {
  const token = lerCookie(req);
  if (!token) return null;
  const [usuario] = await banco.consultar(
    `select u.id, u.nome, u.perfil, u.unidade_id
       from sessoes s join usuarios u on u.id = s.usuario_id
      where s.token_hash = $1 and s.expira_em > now()`,
    [resumir(token)],
  );
  return usuario ?? null;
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
