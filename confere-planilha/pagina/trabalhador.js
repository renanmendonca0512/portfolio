// A leitura e a conferência rodam aqui, fora da tela, que continua respondendo com arquivo grande.
import { lerArquivo, paraCsv } from '../src/arquivo.js';
import { aplicar, aplicarNoCabecalho, conferir, descobrirTipos, relatorio } from '../src/conferir.js';

let tabela = null, achados = null;

const acoes = {
  abrir({ bytes, hoje }) {
    tabela = lerArquivo(bytes);
    const { cabecalho, linhas, separador, codificacao } = tabela;
    const tipos = descobrirTipos(tabela, hoje);
    return { tabela: { cabecalho, separador, codificacao, total: linhas.length }, tipos, ...acoes.conferir({ tipos, hoje }) };
  },
  conferir({ tipos, hoje }) {
    const resultado = conferir(tabela, tipos, hoje);
    achados = resultado.achados;
    return resultado;
  },
  corrigido: ({ aceitos }) =>
    paraCsv(aplicarNoCabecalho(tabela.cabecalho, achados, aceitos), aplicar(tabela.linhas, achados, aceitos), tabela.separador),
  relatorio({ aceitos }) {
    const { cabecalho, linhas } = relatorio(tabela.cabecalho, achados, aceitos);
    return paraCsv(cabecalho, linhas);
  },
};

addEventListener('message', ({ data: { id, acao, dados } }) => {
  try {
    postMessage({ id, resposta: acoes[acao](dados) });
  } catch (erro) {
    postMessage({ id, erro: erro.message });
  }
});
