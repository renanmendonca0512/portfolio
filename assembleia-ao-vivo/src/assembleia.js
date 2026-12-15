import { randomBytes, randomInt } from 'node:crypto';
import { apurar, sha256 } from '../public/sorteio.js';
import { avisar } from './banco.js';

export class ErroDeRegra extends Error {}

// Sem 0/O e 1/I/L, para ninguém errar ao digitar. São 10 letras: 31^10 combinações.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const gerarCodigo = () => Array.from({ length: 10 }, () => LETRAS[randomInt(LETRAS.length)]).join('');

export async function criarAssembleia(banco, { nome, cotas }) {
  if (typeof nome !== 'string' || !nome.trim() || nome.length > 60) throw new ErroDeRegra('Dê um nome de até 60 letras.');
  if (!Number.isInteger(cotas) || cotas < 2 || cotas > 200) throw new ErroDeRegra('O grupo precisa ter de 2 a 200 cotas.');

  const chave = randomBytes(24).toString('base64url');
  const semente = randomBytes(32).toString('hex');
  const codigos = Array.from({ length: cotas }, (_, i) => ({ numero: i + 1, codigo: gerarCodigo() }));
  const comHash = await Promise.all(codigos.map(async (c) => ({ numero: c.numero, hash: await sha256(c.codigo) })));

  await banco.transacao(async (consultar) => {
    // É uma demonstração aberta: o que tem mais de uma semana sai para não acumular.
    await consultar("delete from assembleias where criada_em < now() - interval '7 days'");
    const [{ id }] = await consultar(
      'insert into assembleias (nome, chave_hash, semente, compromisso) values ($1, $2, $3, $4) returning id',
      [nome.trim(), await sha256(chave), semente, await sha256(semente)],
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
    const [aberta] = await consultar(
      `update assembleias set fase = 'lances', encerra_em = clock_timestamp() + make_interval(secs => $2)
        where id = $1 and fase = 'espera' returning encerra_em`,
      [id, segundos],
    );
    if (!aberta) throw new ErroDeRegra('Os lances já foram abertos.');
    await avisar(consultar, id);
    return aberta.encerra_em;
  });
}

// Lances em cotas diferentes andam juntos ("for share"), mas nenhum passa enquanto a
// apuração segura a linha ("for update"). Quem esperou na fila confere a hora de novo,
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

// Pode ser chamada por mais de um servidor ao mesmo tempo: só o primeiro apura.
export async function encerrar(banco, id) {
  return banco.transacao(async (consultar) => {
    const [a] = await consultar('select semente, fase from assembleias where id = $1 for update', [id]);
    const [vencida] = await consultar('select 1 from assembleias where id = $1 and clock_timestamp() >= encerra_em', [id]);
    if (a?.fase !== 'lances' || !vencida) return false;

    const cotas = await consultar('select numero from cotas where assembleia_id = $1 order by numero', [id]);
    const { sorteada, vencedora } = await apurar({
      semente: a.semente, cotas: cotas.map((c) => c.numero), lances: await buscarLances(consultar, id),
    });
    await consultar("update assembleias set fase = 'encerrada', sorteada = $2, vencedora = $3 where id = $1", [id, sorteada, vencedora]);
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
    `select nome, fase, compromisso, sorteada, vencedora,
            case when fase = 'encerrada' then semente end as semente,
            (extract(epoch from encerra_em - clock_timestamp()) * 1000)::int as resta_ms,
            (select count(*) from cotas where assembleia_id = a.id)::int as total
       from assembleias a where id = $1`,
    [id],
  );
  if (!a) return null;
  return { ...a, lances: await buscarLances(banco.consultar, id) };
}

// O que cada um pode ver. Durante os lances, ninguém vê o valor dos outros, nem o
// condutor. A semente só sai do banco depois do encerramento.
export function visaoDe({ lances, ...publico }, cota) {
  return {
    ...publico,
    cota,
    meu_lance: lances.find((l) => l.numero === cota)?.percentual ?? null,
    lances_recebidos: lances.length,
    lances: publico.fase === 'encerrada' ? lances : null,
  };
}

export const emAndamento = async (banco) =>
  (await banco.consultar("select id from assembleias where fase = 'lances'")).map((a) => a.id);
