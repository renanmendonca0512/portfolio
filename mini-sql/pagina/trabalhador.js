// Roda fora da tela: uma consulta pesada não congela a página e pode ser cancelada.
import { lerCsv, paraCsv } from '../src/csv.js';
import { ErroSql, apontar } from '../src/erro.js';
import { executar } from '../src/motor.js';

const LINHAS_NA_TELA = 500;
const tabelas = new Map();
let ultimo = null;

const acoes = {
  carregar({ nome, texto }) {
    const tabela = lerCsv(texto);
    tabelas.set(nome, tabela);
    return { colunas: tabela.colunas, total: tabela.linhas.length };
  },
  executar({ sql }) {
    const inicio = performance.now();
    ultimo = executar(sql, tabelas);
    const { linhas, ...resto } = ultimo;
    return { ...resto, linhas: linhas.slice(0, LINHAS_NA_TELA), total: linhas.length, ms: performance.now() - inicio };
  },
  exportar: () => paraCsv(ultimo.titulos, ultimo.linhas),
};

addEventListener('message', ({ data: { id, acao, ...dados } }) => {
  try {
    postMessage({ id, resposta: acoes[acao](dados) });
  } catch (erro) {
    const local = erro instanceof ErroSql && erro.pos !== null ? { pos: erro.pos, ...apontar(dados.sql, erro.pos) } : null;
    postMessage({ id, erro: { mensagem: erro.message, local } });
  }
});
