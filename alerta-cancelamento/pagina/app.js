import { GABARITO } from '../src/carteira.js';
import { PASSO, estudar } from '../src/estudo.js';
import { explicar } from '../src/regressao.js';
import { VARIAVEIS, emLinha } from '../src/variaveis.js';
import { comSinal, data, decimal, el, inteiro, porcento } from './elementos.js';
import { barrasDeMotivo, graficoDeAlcance, graficoDeCalibracao } from './graficos.js';

const NA_TELA = 12;
const $ = (id) => document.querySelector(`#${id}`);
const estudo = estudar();
const { modelo, alcance, cancelamentos, lista } = estudo;

const comInteiro = (n) => (n > 0 ? `+${inteiro(n)}` : n < 0 ? `−${inteiro(-n)}` : '0');

const grafico = graficoDeAlcance(alcance, cancelamentos);
$('alcance').append(grafico.no);
$('calibracao').append(graficoDeCalibracao(estudo.calibracao));

function mostrarContatos() {
  const n = $('contatos').valueAsNumber;
  $('quantos').textContent = `${inteiro(n)} de ${inteiro(lista.length)}`;
  const opcoes = [
    ['Pela lista do modelo', alcance.modelo[n], 'modelo'],
    ['Por quem mais atrasou', alcance.regra[n], 'regra'],
    ['Sem critério', (n / lista.length) * cancelamentos, 'acaso'],
  ];
  $('numeros').replaceChildren(...opcoes.map(([nome, valor, classe]) => el('div', {},
    el('dt', {}, el('i', { className: `chave ${classe}` }), nome),
    el('dd', {}, inteiro(valor), el('small', {}, `de ${cancelamentos} cancelamentos`)))));
  // A conta mostra quantos a mais; a margem mostra se isso pode ser só sorte.
  const { de, ate, vence } = estudo.vantagem[n / PASSO - 1];
  const ganho = Math.round(alcance.modelo[n] - alcance.regra[n]);
  const certeza = de > 0 ? 'A vantagem se mantém nessa margem, mas o tamanho dela é incerto.' : 'A margem passa pelo zero: aqui, não dá para dizer que o modelo é melhor que a regra.';
  $('vantagem').textContent = n === lista.length ? 'Falando com todas as cotas, a ordem não faz diferença.'
    : `Diferença para a regra do atraso: ${comInteiro(ganho)}. Margem de 95%: de ${comInteiro(Math.round(de))} a ${comInteiro(Math.round(ate))}. O modelo alcançou mais em ${porcento(vence)} dos 1.000 sorteios. ${certeza}`;
  grafico.marcar(n);
}
$('contatos').oninput = mostrarContatos;
mostrarContatos();

function motivos(cota) {
  const { partes } = explicar(modelo, emLinha(cota));
  return VARIAVEIS.map((v, j) => ({ texto: v.dizer(Number(cota[v.chave])), valor: partes[j] }))
    .sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor));
}

function detalhar(cota, botao) {
  for (const outro of $('lista').querySelectorAll('[aria-pressed]')) outro.setAttribute('aria-pressed', outro === botao);
  $('detalhe').replaceChildren(
    el('h3', {}, `Cota ${cota.id}: ${porcento(cota.chance)} de chance`),
    el('p', { className: 'apoio' }, `Vendida em ${data(cota.venda)}. Comparada com uma cota média da carteira:`),
    el('p', { className: 'sentidos', ariaHidden: 'true' }, el('span', {}, '← diminui'), el('span', {}, 'aumenta →')),
    barrasDeMotivo(motivos(cota)));
}

const linhas = lista.slice(0, NA_TELA).map((cota) => {
  const botao = el('button', { type: 'button', className: 'texto', onclick: () => detalhar(cota, botao) }, `Cota ${cota.id}`);
  botao.setAttribute('aria-pressed', 'false');
  return el('tr', {},
    el('td', {}, botao),
    el('td', { className: 'num' }, porcento(cota.chance)),
    el('td', {}, cota.cancelou ? 'Cancelou' : 'Continuou'));
});
$('lista').append(el('table', {},
  el('thead', {}, el('tr', {},
    el('th', { scope: 'col' }, 'Cota'), el('th', { scope: 'col', className: 'num' }, 'Chance'), el('th', { scope: 'col' }, 'O que aconteceu'))),
  el('tbody', {}, ...linhas)));
detalhar(lista[0], $('lista').querySelector('button'));

$('pesos').append(el('table', {},
  el('thead', {}, el('tr', {}, ...['Variável', 'Peso achado', 'Margem de 95%', 'Peso verdadeiro', 'Leitura'].map((t, i) =>
    el('th', { scope: 'col', className: i > 0 && i < 4 ? 'num' : '' }, t)))),
  el('tbody', {}, ...VARIAVEIS.map(({ chave, nome }, j) => {
    const peso = modelo.pesos[j];
    const margem = 1.96 * modelo.erros[j];
    const incerto = Math.abs(peso) < margem;
    return el('tr', {},
      el('td', {}, nome),
      el('td', { className: 'num' }, comSinal(peso)),
      el('td', { className: 'num' }, `${comSinal(peso - margem)} a ${comSinal(peso + margem)}`),
      el('td', { className: 'num' }, GABARITO[chave] === 0 ? '0' : comSinal(GABARITO[chave])),
      el('td', {}, incerto ? 'Sem efeito claro' : `Razão de chances: ${decimal(Math.exp(peso))}`));
  }))));
$('pesos').after(el('p', { className: 'apoio leitura nota' },
  `AUC no teste: ${decimal(estudo.auc.modelo)} para o modelo e ${decimal(estudo.auc.regra)} para a regra do atraso. É a chance de uma cota que cancelou ficar acima de uma que continuou; 0,50 seria cara ou coroa.`));

$('baixar').onclick = () => {
  const titulos = ['cota', 'venda', 'chance', 'motivo_1', 'motivo_2', 'motivo_3'];
  const corpo = lista.slice(0, $('contatos').valueAsNumber).map((cota) =>
    [cota.id, data(cota.venda), decimal(cota.chance, 3), ...motivos(cota).filter((m) => m.valor > 0).slice(0, 3).map((m) => m.texto)]);
  // Só saem números e frases fixas deste arquivo: não há texto de fora que vire fórmula.
  const csv = `﻿${[titulos, ...corpo].map((l) => l.join(';')).join('\r\n')}\r\n`;
  const endereco = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  el('a', { href: endereco, download: 'cotas-para-contato.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(endereco), 1_000);
};
