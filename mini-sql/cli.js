// node cli.js "select segmento, count(*) from vendas group by segmento" dados/vendas.csv
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { decodificar, lerCsv, nomeDaTabela } from './src/csv.js';
import { ErroSql, apontar } from './src/erro.js';
import { executar } from './src/motor.js';

const argumentos = process.argv.slice(2);
const mostrarPlano = argumentos.includes('--plano');
const [sql, ...arquivos] = argumentos.filter((a) => a !== '--plano');

if (!sql || !arquivos.length) {
  console.log('Uso: node cli.js "consulta" arquivo.csv [outro.csv...] [--plano]');
  console.log('Cada arquivo vira uma tabela com o nome dele.');
  process.exit(1);
}

try {
  const tabelas = new Map();
  for (const arquivo of arquivos) {
    tabelas.set(nomeDaTabela(basename(arquivo)), lerCsv(decodificar(await readFile(arquivo))));
  }
  const { titulos, linhas, plano } = executar(sql, tabelas);
  imprimir(titulos, linhas);
  console.log(`(${linhas.length} ${linhas.length === 1 ? 'linha' : 'linhas'})`);
  if (mostrarPlano) {
    console.log();
    imprimir(['passo', 'linhas', 'ms', 'detalhe'], plano.map((p) => [p.nome, p.linhas, Number(p.ms.toFixed(1)), p.detalhe]));
  }
} catch (erro) {
  console.error(`Erro: ${erro.message}`);
  if (erro instanceof ErroSql && erro.pos !== null) console.error(apontar(sql, erro.pos).trecho);
  process.exitCode = 1;
}

function imprimir(titulos, linhas) {
  const texto = (v) => (v === null ? '' : String(v));
  const larguras = titulos.map((t, i) => linhas.reduce((maior, l) => Math.max(maior, texto(l[i]).length), t.length));
  const escrever = (linha) => console.log(linha.map((v, i) =>
    (typeof v === 'number' ? texto(v).padStart(larguras[i]) : texto(v).padEnd(larguras[i]))).join('  ').trimEnd());
  escrever(titulos);
  console.log(larguras.map((n) => '-'.repeat(n)).join('  '));
  linhas.forEach(escrever);
}
