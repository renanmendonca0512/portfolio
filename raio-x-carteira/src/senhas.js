import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
const CUSTO = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function gerarHash(senha) {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal, 32, CUSTO);
  return `${sal.toString('hex')}:${chave.toString('hex')}`;
}

export async function conferirSenha(senha, hash) {
  const [sal, esperado] = hash.split(':').map((parte) => Buffer.from(parte, 'hex'));
  const chave = await derivar(senha, sal, 32, CUSTO);
  return timingSafeEqual(chave, esperado);
}
