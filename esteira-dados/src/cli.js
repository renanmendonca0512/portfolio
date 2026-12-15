import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { abrirBanco, configuracaoDoBanco } from './banco.js';
import { paraCsv } from './csv.js';
import { importar, listarArquivos, listarRejeitadas, resumo } from './esteira.js';
import { gerarCsv } from './exemplo.js';

const AJUDA = `Uso:
  npm run esteira -- importar <arquivo.csv> [--trabalhadores 4] [--lote 500] [--prazo 30]
  npm run esteira -- situacao
  npm run esteira -- rejeitadas <número do arquivo> [--para rejeitadas.csv]
  npm run esteira -- gerar <arquivo.csv> [--linhas 20000]

Se a importação for interrompida, rode o mesmo comando outra vez: ela continua.`;

const { values: opcoes, positionals: [comando, alvo] } = lerArgumentos();
const inteiro = (nome, maximo) => {
  const n = Number(opcoes[nome]);
  if (!Number.isInteger(n) || n < 1 || n > maximo) parar(`--${nome} deve ser um número de 1 a ${maximo}.`);
  return n;
};
// O nome do arquivo e os dados vêm de fora. Sem os caracteres de controle, eles não
// conseguem mover o cursor nem apagar a tela do terminal.
const limpo = (texto) => String(texto).replace(/\p{Cc}/gu, ' ');

try {
  if (comando === 'gerar' && alvo) await gerar();
  else if (comando === 'importar' && alvo) await comBanco(fazerImportacao);
  else if (comando === 'situacao') await comBanco(mostrarSituacao);
  else if (comando === 'rejeitadas' && alvo) await comBanco(mostrarRejeitadas);
  else console.log(AJUDA);
} catch (erro) {
  parar(erro.code === 'ENOENT' ? 'Arquivo não encontrado.' : erro.message);
}

async function comBanco(fazer) {
  const banco = await abrirBanco(configuracaoDoBanco());
  try {
    await fazer(banco);
  } finally {
    await banco.fechar();
  }
}

async function fazerImportacao(banco) {
  const interrupcao = new AbortController();
  process.once('SIGINT', () => {
    console.log('\nTerminando os lotes em andamento...');
    interrupcao.abort();
  });
  let gravados = 0;
  const resultado = await importar(banco, alvo, {
    trabalhadores: inteiro('trabalhadores', 32),
    tamanhoDoLote: inteiro('lote', 5_000),
    prazo: inteiro('prazo', 3_600),
    sinal: interrupcao.signal,
    aoAvancar: (lote) => console.log(`lote ${lote} gravado (${++gravados} nesta execução)`),
  });
  if (resultado.ja_importado) console.log('Este arquivo já foi importado. Nada a fazer.');
  imprimir(resultado);
  if (resultado.situacao === 'com_falha') process.exitCode = 2;
}

async function mostrarSituacao(banco) {
  const arquivos = await listarArquivos(banco);
  if (!arquivos.length) console.log('Nenhum arquivo importado.');
  arquivos.forEach(imprimir);
}

async function mostrarRejeitadas(banco) {
  const id = Number(alvo);
  if (!Number.isInteger(id) || id < 1 || id > 2 ** 31 - 1 || !(await resumo(banco, id))) throw new Error('Arquivo não encontrado. Veja os números em "situacao".');
  const linhas = await listarRejeitadas(banco, id);
  if (opcoes.para) {
    await naoSubstituir(opcoes.para, paraCsv([['linha', 'motivo', 'conteudo'], ...linhas.map((l) => [l.linha, l.motivo, l.conteudo.join(' | ')])]));
    return console.log(`${linhas.length} linhas em ${opcoes.para}`);
  }
  for (const l of linhas.slice(0, 50)) console.log(`linha ${l.linha}: ${l.motivo}\n    ${limpo(l.conteudo.join(' | '))}`);
  if (linhas.length > 50) console.log(`... e mais ${linhas.length - 50}. Use --para para salvar todas.`);
}

async function gerar() {
  const { texto } = gerarCsv({ linhas: inteiro('linhas', 2_000_000) });
  await naoSubstituir(alvo, texto);
  console.log(`Arquivo fictício criado em ${alvo}`);
}

async function naoSubstituir(caminho, texto) {
  if (existsSync(caminho)) throw new Error(`${caminho} já existe. Escolha outro nome.`);
  await writeFile(caminho, texto, { flag: 'wx' });
}

function imprimir(r) {
  const situacao = { dividindo: 'interrompido', processando: 'em andamento', concluido: 'concluído', com_falha: 'com falha' }[r.situacao];
  console.log(`${r.id}. ${limpo(r.nome)}: ${situacao}, ${r.lotes_feitos} de ${r.lotes} lotes`);
  console.log(`   ${r.linhas ?? '?'} linhas, ${r.rejeitadas} rejeitadas, ${r.contratos_valendo} contratos com valor vindo deste arquivo`);
  if (r.erro) console.log(`   ${r.lotes_com_falha} lotes com falha. Erro: ${limpo(r.erro)}`);
}

function lerArgumentos() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        trabalhadores: { type: 'string', default: '4' },
        lote: { type: 'string', default: '500' },
        prazo: { type: 'string', default: '30' },
        linhas: { type: 'string', default: '20000' },
        para: { type: 'string' },
      },
    });
  } catch {
    return parar(AJUDA);
  }
}

function parar(mensagem) {
  console.error(limpo(mensagem) === mensagem ? mensagem : mensagem.split('\n').map(limpo).join('\n'));
  process.exit(1);
}
