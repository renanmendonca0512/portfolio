import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { examinar, lerRegistros } from './csv.js';
import { lerCabecalho, validar } from './validar.js';

const lerSql = (nome) => readFileSync(new URL(`../sql/${nome}.sql`, import.meta.url), 'utf8');
const RESERVAR = lerSql('reservar');
const GRAVAR = lerSql('gravar-contratos');

// Pode ser chamada quantas vezes for preciso, com o mesmo arquivo: continua de onde parou.
export async function importar(banco, caminho, opcoes = {}) {
  const { trabalhadores = 4, aoAvancar = () => {} } = opcoes;
  const arquivo = await dividir(banco, caminho, opcoes);
  if (arquivo.situacao === 'concluido') return { ...await resumo(banco, arquivo.id), ja_importado: true };

  // Quem pede de novo um arquivo com falhas quer tentar outra vez.
  await banco.consultar(
    "update lotes set situacao = 'pendente', tentativas = 0, livre_em = now() where arquivo_id = $1 and situacao = 'falhou'",
    [arquivo.id],
  );
  await banco.consultar("update arquivos set situacao = 'processando', fim_em = null where id = $1 and situacao = 'com_falha'", [arquivo.id]);
  await Promise.all(Array.from({ length: trabalhadores }, () => trabalhar(banco, arquivo.id, { ...opcoes, aoAvancar })));
  await concluir(banco, arquivo.id);
  return { ...await resumo(banco, arquivo.id), ja_importado: false };
}

// 1ª etapa: transforma o arquivo em lotes guardados no banco.
export async function dividir(banco, caminho, { tamanhoDoLote = 500 } = {}) {
  const { hash, codificacao } = await examinar(caminho);
  const registros = lerRegistros(caminho, codificacao);
  // O cabeçalho é conferido antes de registrar: arquivo errado não deixa rastro.
  const { value: primeiro } = await registros.next();
  if (!primeiro) throw new Error('O arquivo está vazio.');
  const cabecalho = lerCabecalho(primeiro.campos);

  await banco.consultar(
    'insert into arquivos (hash, nome, tamanho_do_lote) values ($1, $2, $3) on conflict (hash) do nothing',
    [hash, basename(caminho), tamanhoDoLote],
  );
  const [arquivo] = await banco.consultar('select id, situacao, tamanho_do_lote from arquivos where hash = $1', [hash]);
  if (arquivo.situacao !== 'dividindo') {
    await registros.return();
    return arquivo;
  }

  // Se caiu no meio da divisão, relê e pula os lotes que já estão salvos. O tamanho do
  // lote é o gravado da primeira vez; com outro, os pedaços não se encaixariam.
  const [{ salvos }] = await banco.consultar('select count(*)::int as salvos from lotes where arquivo_id = $1', [arquivo.id]);
  let numero = 0, linhas = 0, lote = [];
  const salvar = async () => {
    numero++;
    if (numero > salvos) {
      await banco.consultar(
        'insert into lotes (arquivo_id, numero, conteudo) values ($1, $2, $3::text::jsonb) on conflict do nothing',
        [arquivo.id, numero, JSON.stringify(lote)],
      );
    }
    lote = [];
  };
  for await (const registro of registros) {
    linhas++;
    lote.push(arrumar(registro, cabecalho));
    if (lote.length === arquivo.tamanho_do_lote) await salvar();
  }
  if (lote.length) await salvar();
  await banco.consultar(
    "update arquivos set situacao = 'processando', linhas = $2 where id = $1 and situacao = 'dividindo'",
    [arquivo.id, linhas],
  );
  return { ...arquivo, situacao: 'processando' };
}

// O PostgreSQL não aceita o caractere nulo em texto, e ele derrubaria o lote inteiro.
function arrumar({ linha, campos }, { largura, posicoes }) {
  const semNulos = (textos) => textos.map((t) => t.replaceAll('\0', '�'));
  if (campos.length !== largura) {
    return { linha, campos: semNulos(campos), torto: `tem ${campos.length} campos, e o cabeçalho tem ${largura}` };
  }
  return { linha, campos: semNulos(posicoes.map((p) => campos[p])) };
}

// 2ª etapa: cada trabalhador reserva um lote, grava e passa para o próximo.
export async function trabalhar(banco, arquivoId, { prazo = 30, maximoDeTentativas = 5, espera = 1, sinal, aoAvancar = () => {} } = {}) {
  while (!sinal?.aborted) {
    const [lote] = await banco.consultar(RESERVAR, [arquivoId, prazo]);
    if (!lote) {
      // Pode haver lote com outro trabalhador, e ele pode cair. Só sai quando não há mais nenhum.
      const [{ falta }] = await banco.consultar(
        `select (extract(epoch from min(livre_em) - clock_timestamp()) * 1000)::float8 as falta
           from lotes where arquivo_id = $1 and situacao in ('pendente', 'reservado')`,
        [arquivoId],
      );
      if (falta === null) return;
      await esperar(Math.min(Math.max(falta, 50), 1_000));
      continue;
    }
    try {
      if (lote.tentativas > maximoDeTentativas) throw new Error('O processo caiu todas as vezes em que pegou este lote.');
      if (await gravarLote(banco, arquivoId, lote)) aoAvancar(lote.numero);
    } catch (erro) {
      await devolver(banco, arquivoId, lote, erro, { maximoDeTentativas, espera });
    }
  }
}

// Linhas, rejeições e situação do lote na mesma transação. Ou entra tudo, ou nada: não há
// instante em que uma queda deixe o lote gravado pela metade ou gravado e não marcado.
async function gravarLote(banco, arquivoId, { numero, reserva, conteudo }) {
  const validadas = conteudo.map((linha) => ({ ...validar(linha), origem: linha }));
  const boas = validadas.filter((v) => v.registro).map((v) => v.registro);
  const ruins = validadas.filter((v) => v.motivo).map(({ motivo, origem }) => ({ motivo, linha: origem.linha, conteudo: origem.campos }));

  return banco.transacao(async (consultar) => {
    // Se o prazo venceu e outro trabalhador assumiu, a reserva mudou. Este aqui desiste.
    const [minha] = await consultar(
      `update lotes set situacao = 'feito', reserva = null, conteudo = null, erro = null
        where arquivo_id = $1 and numero = $2 and reserva = $3 returning numero`,
      [arquivoId, numero, reserva],
    );
    if (!minha) return false;
    if (boas.length) await consultar(GRAVAR, [arquivoId, JSON.stringify(boas)]);
    if (ruins.length) {
      await consultar(
        `insert into rejeitadas (arquivo_id, linha, motivo, conteudo)
         select $1::int, linha, motivo, conteudo
           from jsonb_to_recordset($2::text::jsonb) as r(linha int, motivo text, conteudo jsonb)`,
        [arquivoId, JSON.stringify(ruins)],
      );
    }
    return true;
  });
}

// Tenta de novo mais tarde: 1 s, 2 s, 4 s... Falha passageira se resolve sozinha, e a
// permanente não fica martelando o banco.
async function devolver(banco, arquivoId, { numero, reserva, tentativas }, erro, { maximoDeTentativas, espera }) {
  const desistiu = tentativas >= maximoDeTentativas;
  await banco.consultar(
    `update lotes set situacao = $4, reserva = null, erro = $5, livre_em = clock_timestamp() + make_interval(secs => $6)
      where arquivo_id = $1 and numero = $2 and reserva = $3`,
    [arquivoId, numero, reserva, desistiu ? 'falhou' : 'pendente', String(erro.message).slice(0, 500), espera * 2 ** (tentativas - 1)],
  );
}

async function concluir(banco, arquivoId) {
  await banco.consultar(
    `update arquivos a
        set situacao = case when exists (select 1 from lotes where arquivo_id = a.id and situacao = 'falhou')
                            then 'com_falha' else 'concluido' end,
            fim_em = now()
      where id = $1 and situacao = 'processando'
        and not exists (select 1 from lotes where arquivo_id = a.id and situacao in ('pendente', 'reservado'))`,
    [arquivoId],
  );
}

export async function resumo(banco, arquivoId) {
  const [linha] = await banco.consultar(
    `select a.id, a.nome, a.situacao, a.linhas,
            (select count(*) from lotes where arquivo_id = a.id)::int as lotes,
            (select count(*) from lotes where arquivo_id = a.id and situacao = 'feito')::int as lotes_feitos,
            (select count(*) from lotes where arquivo_id = a.id and situacao = 'falhou')::int as lotes_com_falha,
            (select min(erro) from lotes where arquivo_id = a.id and situacao = 'falhou') as erro,
            (select count(*) from rejeitadas where arquivo_id = a.id)::int as rejeitadas,
            (select count(*) from contratos where arquivo_id = a.id)::int as contratos_valendo
       from arquivos a where id = $1`,
    [arquivoId],
  );
  return linha ?? null;
}

export const listarArquivos = async (banco) =>
  Promise.all((await banco.consultar('select id from arquivos order by id')).map(({ id }) => resumo(banco, id)));

export const listarRejeitadas = (banco, arquivoId) =>
  banco.consultar('select linha, motivo, conteudo from rejeitadas where arquivo_id = $1 order by linha', [arquivoId]);
