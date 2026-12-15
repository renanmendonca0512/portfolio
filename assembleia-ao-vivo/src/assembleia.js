import { randomBytes, randomInt } from 'node:crypto';
import { apurar, horaDaRodada, rodadaAPartirDe, sha256 } from '../public/sorteio.js';
import { avisar } from './banco.js';

// Tempo entre o fim dos lances e o número público. Dá para os lances chegarem a todos os
// navegadores antes de o resultado existir.
const FOLGA = 10;

export class ErroDeRegra extends Error {}

// Sem 0/O e 1/I/L, para ninguém errar ao digitar. São 10 letras: 31^10 combinações.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const gerarCodigo = () => Array.from({ length: 10 }, () => LETRAS[randomInt(LETRAS.length)]).join('');

export async function criarAssembleia(banco, { nome, cotas }) {
  if (typeof nome !== 'string' || !nome.trim() || nome.length > 60) throw new ErroDeRegra('Dê um nome de até 60 letras.');
  if (!Number.isInteger(cotas) || cotas < 2 || cotas > 200) throw new ErroDeRegra('O grupo precisa ter de 2 a 200 cotas.');

  const chave = randomBytes(24).toString('base64url');
  const codigos = Array.from({ length: cotas }, (_, i) => ({ numero: i + 1, codigo: gerarCodigo() }));
  const comHash = await Promise.all(codigos.map(async (c) => ({ numero: c.numero, hash: await sha256(c.codigo) })));

  await banco.transacao(async (consultar) => {
    // É uma demonstração aberta: o que tem mais de uma semana sai para não acumular.
    await consultar("delete from assembleias where criada_em < now() - interval '7 days'");
    const [{ id }] = await consultar(
      'insert into assembleias (nome, chave_hash) values ($1, $2) returning id',
      [nome.trim(), await sha256(chave)],
    );
    await consultar(
      `insert into cotas (assembleia_id, numero, codigo_hash)
       select $1, numero, hash from jsonb_to_recordset($2::text::jsonb) as x(numero int, hash text)`,
      [id, JSON.stringify(comHash)],
    );
  });
  // Única vez em que a chave e os códigos aparecem: no banco só ficam os hashes.
  return { chave, codigos };
}

// Descobre quem está entrando: condutor (chave) ou participante (código da cota).
export async function identificar(banco, credencial) {
  if (typeof credencial !== 'string' || credencial.length > 64) return null;
  const [condutor] = await banco.consultar('select id from assembleias where chave_hash = $1', [await sha256(credencial)]);
  if (condutor) return { assembleia: condutor.id, cota: null };
  const codigo = credencial.trim().toUpperCase();
  const [cota] = await banco.consultar('select assembleia_id, numero from cotas where codigo_hash = $1', [await sha256(codigo)]);
  return cota ? { assembleia: cota.assembleia_id, cota: cota.numero } : null;
}

export async function abrirLances(banco, id, segundos) {
  if (!Number.isInteger(segundos) || segundos < 10 || segundos > 600) throw new ErroDeRegra('O tempo vai de 10 a 600 segundos.');
  return banco.transacao(async (consultar) => {
    const [{ agora }] = await consultar('select extract(epoch from clock_timestamp())::float8 as agora');
    const fim = agora + segundos;
    const [aberta] = await consultar(
      `update assembleias set fase = 'lances', encerra_em = to_timestamp($2), rodada = $3
        where id = $1 and fase = 'espera' returning id`,
      [id, fim, rodadaAPartirDe(fim + FOLGA)],
    );
    if (!aberta) throw new ErroDeRegra('Os lances já foram abertos.');
    await avisar(consultar, id);
  });
}

// Lances em cotas diferentes andam juntos ("for share"), mas nenhum passa enquanto o
// fechamento segura a linha ("for update"). Quem esperou na fila confere a hora de novo,
// com clock_timestamp(): now() traria a hora em que a transação começou.
export async function darLance(banco, id, cota, percentual) {
  if (typeof percentual !== 'number' || !(percentual >= 1 && percentual <= 99)) throw new ErroDeRegra('O lance vai de 1% a 99%.');
  if (Math.abs(percentual * 100 - Math.round(percentual * 100)) > 1e-6) throw new ErroDeRegra('Use no máximo duas casas decimais.');

  await banco.transacao(async (consultar) => {
    await consultar('select 1 from assembleias where id = $1 for share', [id]);
    const [aberta] = await consultar(
      "select 1 from assembleias where id = $1 and fase = 'lances' and clock_timestamp() < encerra_em",
      [id],
    );
    if (!aberta) throw new ErroDeRegra('Os lances não estão abertos.');
    await consultar(
      `insert into lances (assembleia_id, numero, percentual) values ($1, $2, $3)
       on conflict (assembleia_id, numero) do update
         set percentual = excluded.percentual, simulado = false, em = clock_timestamp()`,
      [id, cota, percentual],
    );
    await avisar(consultar, id);
  });
}

// As duas próximas podem ser chamadas por mais de um servidor ao mesmo tempo: só o primeiro muda a fase.
export async function fecharLances(banco, id) {
  return banco.transacao(async (consultar) => {
    await consultar('select 1 from assembleias where id = $1 for update', [id]);
    const [fechada] = await consultar(
      "update assembleias set fase = 'apurando' where id = $1 and fase = 'lances' and clock_timestamp() >= encerra_em returning id",
      [id],
    );
    if (fechada) await avisar(consultar, id);
    return Boolean(fechada);
  });
}

// `publico` é o número da rodada anunciada na abertura.
export async function encerrar(banco, id, publico) {
  return banco.transacao(async (consultar) => {
    const [a] = await consultar('select fase from assembleias where id = $1 for update', [id]);
    if (a?.fase !== 'apurando') return false;

    const cotas = await consultar('select numero from cotas where assembleia_id = $1 order by numero', [id]);
    const { sorteada, vencedora } = await apurar({
      publico, cotas: cotas.map((c) => c.numero), lances: await buscarLances(consultar, id),
    });
    await consultar("update assembleias set fase = 'encerrada', sorteada = $2, vencedora = $3, numero_publico = $4 where id = $1", [id, sorteada, vencedora, publico]);
    await avisar(consultar, id);
    return true;
  });
}

const buscarLances = (consultar, id) =>
  consultar('select numero, percentual::float8 as percentual, simulado from lances where assembleia_id = $1 order by numero', [id]);

// Para demonstrar com poucas pessoas. Fica marcado no banco e na tela, e nunca troca
// o lance de alguém. `presentes` são as cotas com gente conectada: essas decidem sozinhas.
export async function simularLances(banco, id, presentes) {
  return banco.transacao(async (consultar) => {
    await consultar('select 1 from assembleias where id = $1 for share', [id]);
    const criados = await consultar(
      `insert into lances (assembleia_id, numero, percentual, simulado)
       select c.assembleia_id, c.numero, round((15 + random() * 40)::numeric, 2), true
         from cotas c join assembleias a on a.id = c.assembleia_id
        where a.id = $1 and a.fase = 'lances' and clock_timestamp() < a.encerra_em
          and c.numero not in (select valor::int from jsonb_array_elements_text($2::text::jsonb) as x(valor))
       on conflict (assembleia_id, numero) do nothing
       returning numero`,
      [id, JSON.stringify(presentes)],
    );
    if (!criados.length) throw new ErroDeRegra('Não há cota livre para simular agora.');
    await avisar(consultar, id);
    return criados.length;
  });
}

// É lida uma vez por mudança, e não uma vez por pessoa conectada.
export async function lerSituacao(banco, id) {
  const [a] = await banco.consultar(
    `select nome, fase, rodada, numero_publico, sorteada, vencedora,
            extract(epoch from encerra_em)::float8 as fim, extract(epoch from clock_timestamp())::float8 as agora,
            (select count(*) from cotas where assembleia_id = a.id)::int as total
       from assembleias a where id = $1`,
    [id],
  );
  if (!a) return null;
  const { fim, agora, ...resto } = a;
  // Quanto falta para a próxima fase: o fim dos lances ou a hora do número público.
  const proxima = { lances: fim, apurando: a.rodada && horaDaRodada(a.rodada) }[a.fase];
  return { ...resto, resta_ms: proxima ? Math.round((proxima - agora) * 1_000) : null, lances: await buscarLances(banco.consultar, id) };
}

// O que cada um pode ver. Durante os lances, ninguém vê o valor dos outros, nem o condutor.
// Fechados os lances, todos aparecem de uma vez, antes de o número do sorteio existir.
export function visaoDe({ lances, ...publico }, cota) {
  return {
    ...publico,
    cota,
    meu_lance: lances.find((l) => l.numero === cota)?.percentual ?? null,
    lances_recebidos: lances.length,
    lances: ['apurando', 'encerrada'].includes(publico.fase) ? lances : null,
  };
}

export const emAndamento = async (banco) =>
  (await banco.consultar("select id from assembleias where fase in ('lances', 'apurando')")).map((a) => a.id);
