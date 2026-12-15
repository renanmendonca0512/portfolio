import { CAMPOS, EXEMPLO, cenarios, comparar, custoDoConsorcio, doEndereco, lerPlano, paraEndereco } from '../src/comparar.js';
import { cartaNoMes } from '../src/consorcio.js';
import { centavos, el, porcento, reais } from './elementos.js';
import { desenharGrafico } from './grafico.js';

const $ = (id) => document.getElementById(id);
const formulario = $('plano');
let atual = null;

const LEITURAS = {
  ate: ({ mes }) => `Com estes números, o consórcio custa menos se a contemplação vier até o mês ${mes}.`,
  desde: ({ mes }) => `Com estes números, o consórcio custa menos se a contemplação vier do mês ${mes} em diante.`,
  alguns: ({ quantos }) => `Com estes números, o consórcio custa menos em ${quantos} dos meses possíveis de contemplação.`,
  todos: () => 'Com estes números, o consórcio custa menos em qualquer mês de contemplação.',
  nenhum: () => 'Com estes números, o financiamento custa menos em qualquer mês de contemplação.',
};

function calcular() {
  const { plano, erros = {} } = lerPlano(Object.fromEntries(new FormData(formulario)));
  for (const campo of Object.keys(CAMPOS)) {
    const entrada = formulario.elements[campo];
    entrada.parentNode.classList.toggle('invalido', campo in erros);
    entrada.setAttribute('aria-invalid', campo in erros);
  }
  $('copiado').textContent = '';
  $('erros').textContent = Object.values(erros).join('\n');
  $('erros').hidden = Boolean(plano);
  // Com erro, o último resultado fica apagado: ele é de outros números.
  $('resultado').classList.toggle('antigo', !plano);
  if (!plano) return;

  atual = { plano, ...comparar(plano), casos: cenarios(plano.prazo).map((c) => ({ ...c, ...custoDoConsorcio(plano, c.mes) })) };
  $('leitura').textContent = LEITURAS[atual.leitura.tipo](atual.leitura);
  desenharGrafico($('grafico'), atual);
  desenharCenarios();
  const escolhido = $('cenario').value || 'cedo';
  $('cenario').replaceChildren(...atual.casos.map((c) => el('option', { value: c.id, textContent: `${c.nome.toLowerCase()}, mês ${c.mes}`, selected: c.id === escolhido })));
  desenharContas();
}

function desenharCenarios() {
  const { casos, financiamento } = atual;
  const linha = (titulo, doCaso, doFinanciamento, className = '') => el('tr', { className },
    el('th', { scope: 'row', textContent: titulo }), ...casos.map((c) => el('td', { textContent: doCaso(c) })), el('td', { textContent: doFinanciamento }));
  const depois = (c) => (c.meses.length > c.mes ? centavos(c.meses[c.mes].parcela) : 'nenhuma');
  $('cenarios').replaceChildren(el('table', {},
    el('thead', {}, el('tr', {}, el('th'),
      ...casos.map((c) => el('th', { scope: 'col' }, c.nome, el('small', { textContent: `mês ${c.mes}` }))),
      el('th', { scope: 'col' }, 'Financiamento', el('small', { textContent: 'recebe já' })))),
    el('tbody', {},
      linha('Crédito que recebe', (c) => reais(c.recebido.credito), reais(financiamento.valor)),
      linha('Lance ou entrada do bolso', (c) => reais(c.recebido.lanceDoBolso), reais(financiamento.entrada)),
      linha('Primeira parcela, sem seguro', (c) => centavos(c.meses[0].parcela), centavos(financiamento.parcela)),
      linha('Parcela depois de receber, sem seguro', depois, centavos(financiamento.parcela)),
      linha('Quantas parcelas', (c) => c.meses.length, financiamento.meses.length),
      linha('Soma das parcelas', (c) => reais(c.parcelas), reais(financiamento.parcelas)),
      linha('Soma dos seguros', (c) => reais(c.seguros), reais(financiamento.seguros)),
      linha('Gasto enquanto espera', (c) => reais(c.espera), reais(0)),
      linha('Sobra da carta, sem lance embutido', (c) => (c.sobra > 0.5 ? `− ${reais(c.sobra)}` : reais(0)), reais(0)),
      linha('Total que sai do bolso', (c) => reais(c.desembolso), reais(financiamento.desembolso)),
      linha('Custo em dinheiro de hoje', (c) => reais(c.hoje), reais(financiamento.hoje), 'final'))));
}

function desenharContas() {
  const { plano, casos, financiamento: f } = atual;
  const c = casos.find((caso) => caso.id === $('cenario').value);
  const { recebido: r } = c;
  const anos = Math.floor((c.mes - 1) / 12);
  const total = 1 + plano.taxa + plano.fundo;
  const pagoAntes = c.fatiaInicial * Math.min(c.mes, c.meses.length);
  const lance = r.lanceTotal / r.carta;
  const falta = Math.max(0, total - pagoAntes - lance);
  const conta = (nome, formula, ...numeros) => el('div', { className: 'conta' }, el('p', { textContent: nome }), el('code', { textContent: formula }), ...numeros.map((n) => el('code', { className: 'numeros', textContent: n })));

  $('formulas').replaceChildren(...[
    conta('Primeira parcela', 'carta × (100% + taxa de administração + fundo de reserva) ÷ prazo',
      `${reais(plano.carta)} × ${porcento(total)} ÷ ${plano.prazo} = ${centavos(c.meses[0].parcela)}`),
    conta(`Carta no mês ${c.mes}`, 'carta × (1 + reajuste) ^ aniversários do grupo',
      `${reais(plano.carta)} × (1 + ${porcento(plano.reajuste)}) ^ ${anos} = ${reais(cartaNoMes(plano, c.mes))}`),
    conta('Crédito recebido', 'carta do mês × (100% − parte embutida do lance)',
      `${reais(r.carta)} × (100% − ${porcento(r.lanceEmbutido / r.carta)}) = ${reais(r.credito)}`),
    plano.base === 'total' && conta('Lance em % da carta', 'lance informado × (100% + taxa de administração + fundo de reserva)',
      `${porcento(plano.lance / total)} × ${porcento(total)} = ${porcento(plano.lance)} da carta`),
    plano.seguro > 0 && conta('Seguro do primeiro mês', 'carta × (100% + taxas) × seguro ao mês',
      `${reais(plano.carta)} × ${porcento(total)} × ${porcento(plano.seguro, 4)} = ${centavos(c.meses[0].seguro)}`),
    conta('O que ainda falta pagar', '100% + taxas − parcelas pagas − lance',
      `${porcento(total)} − ${porcento(pagoAntes)} − ${porcento(lance)} = ${porcento(falta)} da carta`,
      falta < 1e-9 ? 'Não sobra parcela.'
        : plano.uso === 'prazo'
          ? `${porcento(falta)} ÷ ${porcento(c.fatiaInicial, 4)} por mês = mais ${c.meses.length - c.mes} parcelas, a última pode ser menor`
          : `${porcento(falta)} ÷ ${plano.prazo - c.mes} meses = ${porcento(c.fatiaDepois, 4)} da carta por mês`),
    conta('Parcela do financiamento (tabela Price)', 'valor financiado × i ÷ (1 − (1 + i) ^ −n), em que i são os juros do mês',
      `i = (1 + ${porcento(plano.jurosAoAno)}) ^ (1 ÷ 12) − 1 = ${porcento(f.juros, 4)}`,
      `${reais(f.financiado)} com ${plano.parcelasFinanciamento} parcelas = ${centavos(f.parcela)}`),
    conta('Custo em dinheiro de hoje', 'soma de cada pagamento ÷ (1 + rendimento ao ano) ^ (mês ÷ 12)',
      `consórcio: ${reais(c.hoje)}, financiamento: ${reais(f.hoje)}`),
  ].filter(Boolean));

  const porAno = [];
  for (const m of c.meses) {
    const ano = Math.ceil(m.mes / 12) - 1;
    porAno[ano] ??= { parcela: m.parcela, pago: 0, lance: 0 };
    porAno[ano].pago += m.parcela;
    porAno[ano].lance += m.lance;
    porAno[ano].saldo = m.saldo;
  }
  $('anos').replaceChildren(el('table', {},
    el('thead', {}, el('tr', {}, ...['Ano', 'Primeira parcela do ano', 'Parcelas do ano', 'Lance do bolso', 'Falta pagar'].map((textContent) => el('th', { scope: 'col', textContent })))),
    el('tbody', {}, ...porAno.map((a, i) => el('tr', {}, el('th', { scope: 'row', textContent: i + 1 }),
      ...[centavos(a.parcela), reais(a.pago), a.lance ? reais(a.lance) : '', reais(a.saldo)].map((textContent) => el('td', { textContent })))))));
}

const preencher = (textos) => {
  for (const [campo, valor] of Object.entries(textos)) formulario.elements[campo].value = valor;
  // Um link com opção desconhecida deixaria a lista em branco.
  for (const lista of formulario.querySelectorAll('select')) if (lista.selectedIndex === -1) lista.selectedIndex = 0;
  calcular();
};
$('link').addEventListener('click', async () => {
  const endereco = `${location.href.split('#')[0]}#${paraEndereco(Object.fromEntries(new FormData(formulario)))}`;
  history.replaceState(null, '', endereco);
  try {
    await navigator.clipboard.writeText(endereco);
    $('copiado').textContent = 'Link copiado.';
  } catch {
    $('copiado').textContent = 'Copie o endereço lá em cima: ele já tem os seus números.';
  }
});
$('limpar').addEventListener('click', () => {
  history.replaceState(null, '', location.href.split('#')[0]);
  $('copiado').textContent = '';
  preencher(EXEMPLO);
});
addEventListener('hashchange', () => preencher(doEndereco(location.hash)));
formulario.addEventListener('submit', (e) => e.preventDefault());
formulario.addEventListener('input', calcular);
$('cenario').addEventListener('change', desenharContas);
let largura = innerWidth;
addEventListener('resize', () => {
  if (atual && innerWidth !== largura) desenharGrafico($('grafico'), atual);
  largura = innerWidth;
});
preencher(doEndereco(location.hash));
