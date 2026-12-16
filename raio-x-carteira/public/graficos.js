import { el, svg, tabela, vazio } from './elementos.js';
import { dinheiro, inteiro, mesAno, porcento } from './formatos.js';

const dica = document.querySelector('#dica');

function comDica(no, texto) {
  const mostrar = () => {
    dica.textContent = texto;
    dica.hidden = false;
    const alvo = no.getBoundingClientRect();
    const { width, height } = dica.getBoundingClientRect();
    const x = alvo.left + alvo.width / 2 - width / 2;
    dica.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
    dica.style.top = `${Math.max(8, alvo.top - height - 6)}px`;
  };
  const esconder = () => { dica.hidden = true; };
  no.addEventListener('pointerenter', mostrar);
  no.addEventListener('pointerleave', esconder);
  no.addEventListener('focus', mostrar);
  no.addEventListener('blur', esconder);
  return no;
}

export function curva(linhas) {
  if (!linhas.length) return vazio();
  const L = 640, A = 260, esquerda = 40, base = A - 40, topo = 22;
  const pico = Math.max(...linhas.map((l) => l.taxa));
  const passo = [0.01, 0.02, 0.05, 0.1, 0.2].find((p) => pico / p <= 4) ?? 0.25;
  const teto = Math.max(passo, Math.ceil(pico / passo) * passo);
  const y = (v) => base - (v / teto) * (base - topo);
  const banda = (L - esquerda) / linhas.length;
  const largura = Math.min(24, banda - 8);

  const desenho = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'group', 'aria-label': 'Taxa de cancelamento em cada mês de vida' });
  for (let v = 0; v <= teto + 1e-9; v += passo) {
    desenho.append(
      svg('line', { class: 'grade', x1: esquerda, x2: L, y1: y(v), y2: y(v) }),
      svg('text', { x: esquerda - 8, y: y(v) + 4, 'text-anchor': 'end' }, porcento(v, 0)),
    );
  }
  linhas.forEach((linha, i) => {
    const centro = esquerda + banda * (i + 0.5);
    const texto = `${linha.mes}º mês: ${porcento(linha.taxa)}\n${inteiro(linha.cancelamentos)} de ${inteiro(linha.em_risco)} cotas`;
    const grupo = svg('g', { tabindex: 0, role: 'img', 'aria-label': texto },
      svg('path', { class: 'coluna', d: coluna(centro - largura / 2, y(linha.taxa), largura, base) }),
      svg('text', { x: centro, y: base + 19, 'text-anchor': 'middle' }, `${linha.mes}º`),
      svg('rect', { class: 'alvo', x: centro - banda / 2, y: topo, width: banda, height: base - topo }),
    );
    if (linha.taxa === pico && pico > 0) {
      grupo.append(svg('text', { class: 'valor', x: centro, y: y(linha.taxa) - 7, 'text-anchor': 'middle' }, porcento(linha.taxa)));
    }
    desenho.append(comDica(grupo, texto));
  });
  desenho.append(svg('text', { x: (esquerda + L) / 2, y: A - 4, 'text-anchor': 'middle' }, 'mês de vida da cota'));
  return desenho;
}

// Coluna com os cantos de cima arredondados e a base reta.
function coluna(x, y, largura, base) {
  const raio = Math.min(4, base - y);
  return `M${x},${base}V${y + raio}q0,${-raio} ${raio},${-raio}h${largura - 2 * raio}q${raio},0 ${raio},${raio}V${base}z`;
}

export const curvaEmTabela = (linhas) => tabela([
  { titulo: 'Mês de vida', valor: (l) => `${l.mes}º` },
  { titulo: 'Começaram ativas', num: true, valor: (l) => inteiro(l.em_risco) },
  { titulo: 'Cancelaram', num: true, valor: (l) => inteiro(l.cancelamentos) },
  { titulo: 'Taxa', num: true, valor: (l) => porcento(l.taxa) },
], linhas);

export function atrasos(linhas) {
  if (!linhas.length) return vazio('Ainda não há cotas com 12 meses completos e parcelas informadas neste recorte.');
  const nomes = ['Nenhuma em atraso', '1 em atraso', '2 ou 3 em atraso'];
  const maior = Math.max(...linhas.map((l) => l.taxa), 0.01);
  return el('div', {}, ...linhas.map((l) =>
    el('div', { className: 'barra' },
      el('span', {}, nomes[l.parcelas_atrasadas]),
      el('b', {}, porcento(l.taxa)),
      el('div', { className: 'trilho' }, el('div', { estilo: { width: `${(l.taxa / maior) * 100}%` } })),
      el('small', {}, `${inteiro(l.cancelamentos)} de ${inteiro(l.cotas)} cotas${l.cotas < 30 ? ' (amostra pequena)' : ''}`),
    )));
}

export function safras(linhas, aoEscolher) {
  if (!linhas.length) return vazio('Nenhuma safra completou 1 mês neste recorte.');
  const porSafra = new Map();
  for (const l of linhas) {
    if (!porSafra.has(l.safra)) porSafra.set(l.safra, { vendidas: l.vendidas, meses: [] });
    porSafra.get(l.safra).meses[l.mes] = l.permanencia;
  }
  const meses = Array.from({ length: 12 }, (_, i) => i + 1);
  const corpo = [...porSafra].map(([safra, { vendidas, meses: valores }]) =>
    el('tr', {},
      el('td', {}, el('button', { type: 'button', className: 'texto', onclick: () => aoEscolher(safra) }, mesAno(safra))),
      el('td', { className: 'num' }, inteiro(vendidas)),
      ...meses.map((m) => (valores[m] === undefined
        ? el('td')
        : el('td', { className: tom(valores[m]) }, porcento(valores[m], 0)))),
    ));
  return el('table', { className: 'calor' },
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, 'Safra'),
      el('th', { scope: 'col', className: 'num' }, 'Vendas'),
      ...meses.map((m) => el('th', { scope: 'col' }, `${m}º`)))),
    el('tbody', {}, ...corpo));
}

// Degraus fixos, para a cor significar o mesmo em qualquer filtro.
function tom(permanencia) {
  const perda = 1 - permanencia;
  return `c${[0.05, 0.1, 0.2, 0.3, 0.4].filter((corte) => perda >= corte).length}`;
}

const SITUACOES = {
  acima: ['▲', 'Acima da média'],
  abaixo: ['▼', 'Abaixo da média'],
  na_media: ['', 'Dentro do esperado'],
  poucas_vendas: ['', 'Poucas vendas'],
};

export function consultores(linhas, aoEscolher) {
  if (!linhas.length) return vazio('Nenhuma cota completou 6 meses neste recorte.');
  const teto = Math.max(...linhas.map((l) => l.maximo));
  const posicao = (v) => `${(v / teto) * 100}%`;
  return tabela([
    { titulo: 'Consultor', valor: (l) => el('button', { type: 'button', className: 'texto', onclick: () => aoEscolher(l) }, l.consultor) },
    { titulo: 'Unidade', valor: (l) => l.unidade },
    { titulo: 'Cotas', num: true, valor: (l) => inteiro(l.vendas) },
    { titulo: 'Taxa', num: true, valor: (l) => porcento(l.taxa) },
    {
      titulo: `Margem de incerteza (média: ${porcento(linhas[0].media)})`,
      valor: (l) => comDica(el('div', { className: 'faixa' },
        el('u', { estilo: { left: posicao(l.media) } }),
        el('i', { estilo: { left: posicao(l.minimo), width: posicao(l.maximo - l.minimo) } }),
        el('b', { estilo: { left: posicao(l.taxa) } }),
      ), `${l.consultor}: entre ${porcento(l.minimo)} e ${porcento(l.maximo)}\n${l.cancelamentos} de ${l.vendas} cotas`),
    },
    { titulo: 'Crédito cancelado', num: true, valor: (l) => dinheiro(l.credito_cancelado) },
    {
      titulo: 'Situação',
      valor: (l) => {
        const [sinal, nome] = SITUACOES[l.situacao];
        return el('span', { className: `situacao ${l.situacao}` }, el('span', { ariaHidden: 'true' }, sinal), nome);
      },
    },
  ], linhas);
}
