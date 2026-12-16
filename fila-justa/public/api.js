// A versão online troca estas duas partes: lá, a API roda dentro da própria página.
const conexao = {
  pedir: (caminho, opcoes) => fetch(caminho, opcoes),
  irParaEntrada: (motivo) => location.replace(`/entrar.html${motivo ? `?${motivo}` : ''}`),
};
export const usarConexao = (outra) => Object.assign(conexao, outra);
export const irParaEntrada = (motivo) => conexao.irParaEntrada(motivo);

export async function api(rota, { metodo = 'GET', corpo } = {}) {
  let res;
  try {
    res = await conexao.pedir(`/api/${rota}`, {
      method: metodo,
      headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new Error('Sem conexão com o servidor.');
  }
  if (res.status === 401) {
    irParaEntrada();
    return new Promise(() => {}); // a página já está trocando
  }
  const dados = res.headers.get('content-type').includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new Error(dados.erro);
  return dados;
}
