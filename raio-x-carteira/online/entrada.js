// O painel é o mesmo do servidor. Para não haver duas cópias do HTML, ele é lido de public/.
const estado = document.querySelector('#abrindo');

const trabalhador = new Worker(new URL('trabalhador.js', import.meta.url), { type: 'module' });
const esperas = new Map();
let pedidos = 0;
trabalhador.onmessage = ({ data: { id, valor, erro } }) => {
  const { resolver, recusar } = esperas.get(id);
  esperas.delete(id);
  if (erro) recusar(new Error(erro));
  else resolver(valor);
};
trabalhador.onerror = () => {
  for (const { recusar } of esperas.values()) recusar(new Error('Este navegador não conseguiu abrir o banco de dados. Tente um mais novo.'));
  esperas.clear();
};
const pedir = (acao, dados) => new Promise((resolver, recusar) => {
  const id = ++pedidos;
  esperas.set(id, { resolver, recusar });
  trabalhador.postMessage({ id, acao, dados });
});

const fonte = {
  eu: () => pedir('eu'),
  indicador: (nome, params) => pedir('indicador', { nome, filtros: Object.fromEntries(params) }),
  cancelamentos: (params) => pedir('cancelamentos', { filtros: Object.fromEntries(params) }),
  sql: (nome) => pedir('sql', { nome }),
  importar: (dados) => pedir('importar', dados),
  exemplo: () => pedir('exemplo'),
  async baixarCsv(params) {
    const texto = await pedir('csv', { filtros: Object.fromEntries(params) });
    return URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  },
};

try {
  const [html] = await Promise.all([
    fetch(new URL('../public/index.html', import.meta.url)).then((res) => res.text()),
    fonte.eu(), // espera o banco ficar pronto antes de trocar a tela
  ]);
  document.body.replaceChildren(...new DOMParser().parseFromString(html, 'text/html').body.children);
  // Só agora: o painel procura os elementos da página assim que é carregado.
  const { iniciar } = await import('../public/painel.js');
  iniciar(fonte);
} catch (erro) {
  estado.textContent = erro.message;
}
