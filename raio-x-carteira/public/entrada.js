// O painel recebe de onde vêm os dados. Aqui, da API; na versão online, de um banco no navegador.
import { iniciar } from './painel.js';

async function pedir(rota, opcoes) {
  const res = await fetch(`/api/${rota}`, opcoes);
  if (res.status === 401) {
    location.replace('/entrar.html');
    return new Promise(() => {}); // a página já está trocando
  }
  const corpo = res.headers.get('content-type').includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new Error(corpo.erro);
  return corpo;
}

iniciar({
  eu: () => pedir('eu'),
  indicador: (nome, params) => pedir(`indicadores/${nome}?${params}`),
  cancelamentos: (params) => pedir(`cancelamentos?${params}`),
  sql: (nome) => pedir(`sql/${nome}`),
  baixarCsv: async (params) => `/api/cancelamentos.csv?${params}`,
  importar: (dados) => pedir('carteira', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
  }),
  async sair() {
    await fetch('/api/sair', { method: 'POST' });
    location.replace('/entrar.html');
  },
});
