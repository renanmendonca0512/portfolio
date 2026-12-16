// A versão online não tem servidor: o PostgreSQL roda aqui, dentro do navegador, numa tarefa
// separada para a tela não travar. O SQL, os filtros e o CSV são os mesmos do servidor.
import { PGlite } from './pglite/index.js';
import { gerarCarteira, DATA_BASE } from '../src/carteira-ficticia.js';
import { COLUNAS_CSV, CONSULTAS, INDICADORES, criarConsultas } from '../src/consultas.js';
import { paraCsv } from '../src/csv.js';
import { ErroDeEntrada, lerFiltros } from '../src/filtros.js';
import { gravarCarteira } from '../src/gravar.js';
import { lerCarteira } from '../src/importar.js';

const USUARIO = { nome: 'Versão online', perfil: 'diretoria', unidade_id: null };

async function lerSql(caminho) {
  const res = await fetch(new URL(`../sql/${caminho}.sql`, import.meta.url));
  if (!res.ok) throw new Error(`Não foi possível baixar ${caminho}.sql.`);
  return res.text();
}

async function preparar() {
  const [pglite, sql, tabelas, visoes] = await Promise.all([
    PGlite.create(),
    Promise.all(CONSULTAS.map(async (nome) => [nome, await lerSql(`consultas/${nome}`)])),
    lerSql('01-tabelas'),
    lerSql('02-visoes'),
  ]);
  await pglite.exec(tabelas);
  await pglite.exec(visoes);
  const textos = new Map(sql);
  const consultas = criarConsultas({ consultar: async (texto, valores) => (await pglite.query(texto, valores)).rows }, textos);
  const trocar = (dados) => pglite.transaction((tx) =>
    gravarCarteira(async (texto, valores) => (await tx.query(texto, valores)).rows, dados));
  const exemplo = () => trocar({ carteira: gerarCarteira(), dataBase: DATA_BASE, ficticia: true });
  await exemplo();

  return {
    eu: async () => ({ ...USUARIO, ...await consultas.opcoesDeFiltro(USUARIO) }),
    indicador: ({ nome, filtros }) => {
      if (!INDICADORES.includes(nome)) throw new ErroDeEntrada('Indicador não encontrado.', 404);
      return consultas.indicador(nome, lerFiltros(filtros, USUARIO));
    },
    cancelamentos: ({ filtros }) => consultas.listaDeCancelamentos(lerFiltros(filtros, USUARIO)),
    csv: async ({ filtros }) => paraCsv(await consultas.cancelamentos(lerFiltros(filtros, USUARIO)), COLUNAS_CSV),
    sql: ({ nome }) => textos.get(nome),
    importar: (dados) => trocar(lerCarteira(dados)),
    exemplo,
  };
}

const acoes = preparar();
self.onmessage = async ({ data: { id, acao, dados } }) => {
  try {
    postMessage({ id, valor: await (await acoes)[acao](dados) });
  } catch (erro) {
    if (!(erro instanceof ErroDeEntrada)) console.error(erro);
    postMessage({ id, erro: erro instanceof ErroDeEntrada ? erro.message : 'Algo deu errado. Recarregue a página.' });
  }
};
