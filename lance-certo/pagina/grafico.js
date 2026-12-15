import { mil, reais, svg } from './elementos.js';

const dica = document.getElementById('dica');

// Custo em dinheiro de hoje para cada mês de contemplação, contra o do financiamento.
// É desenhado na largura real da tela, para o texto não encolher no celular.
export function desenharGrafico(caixa, { porMes, financiamento, leitura }) {
  const L = Math.max(300, caixa.clientWidth), A = L < 500 ? 280 : 340;
  const esquerda = 58, direita = 12, topo = 26, base = A - 44, n = porMes.length;
  const valores = [...porMes.map((m) => m.hoje), financiamento.hoje];
  const passo = passoRedondo((Math.max(...valores) - Math.min(...valores)) / 4);
  const piso = Math.floor(Math.min(...valores) / passo) * passo;
  const teto = Math.max(piso + passo, Math.ceil(Math.max(...valores) / passo) * passo);
  const x = (mes) => esquerda + ((mes - 1) / (n - 1)) * (L - esquerda - direita);
  const y = (v) => base - ((v - piso) / (teto - piso)) * (base - topo);

  const desenho = svg('svg', { viewBox: `0 0 ${L} ${A}`, height: A, role: 'img', 'aria-label': 'Custo do consórcio conforme o mês da contemplação, comparado ao do financiamento. Os números estão na tabela abaixo.' });
  for (let v = piso; v <= teto + passo / 2; v += passo) {
    desenho.append(svg('line', { class: 'grade', x1: esquerda, x2: L - direita, y1: y(v), y2: y(v) }), svg('text', { x: esquerda - 8, y: y(v) + 4, 'text-anchor': 'end' }, mil(v)));
  }
  const saltos = [1, 2, 3, 6, 12, 24, 36, 60, 120].find((s) => n / s <= (L < 500 ? 5 : 9));
  for (let mes = saltos; mes <= n; mes += saltos) desenho.append(svg('text', { x: x(mes), y: base + 20, 'text-anchor': mes === n ? 'end' : 'middle' }, String(mes)));
  desenho.append(svg('text', { x: (esquerda + L - direita) / 2, y: A - 4, 'text-anchor': 'middle' }, 'mês da contemplação'));

  if (leitura.tipo === 'ate' || leitura.tipo === 'desde') {
    const noFim = x(leitura.mes) > L * 0.75;
    desenho.append(
      svg('line', { class: 'limite', x1: x(leitura.mes), x2: x(leitura.mes), y1: topo - 8, y2: base }),
      svg('text', { class: 'forte', x: x(leitura.mes) + (noFim ? -6 : 6), y: topo - 8, 'text-anchor': noFim ? 'end' : 'start' }, `mês ${leitura.mes}`));
  }
  const marca = svg('g', { class: 'marca', visibility: 'hidden' }, svg('line', { y1: topo, y2: base }), svg('circle', { r: 4.5, class: 'consorcio' }), svg('circle', { r: 4.5, class: 'financiamento', cy: y(financiamento.hoje) }));
  desenho.append(
    svg('line', { class: 'linha financiamento', x1: esquerda, x2: L - direita, y1: y(financiamento.hoje), y2: y(financiamento.hoje) }),
    svg('polyline', { class: 'linha consorcio', points: porMes.map((m) => `${x(m.mes).toFixed(1)},${y(m.hoje).toFixed(1)}`).join(' ') }), marca);

  desenho.addEventListener('pointermove', (e) => {
    const lado = desenho.getBoundingClientRect();
    const mes = Math.round(((((e.clientX - lado.left) / lado.width) * L - esquerda) / (L - esquerda - direita)) * (n - 1)) + 1;
    if (mes < 1 || mes > n) return sair();
    const { hoje } = porMes[mes - 1];
    marca.setAttribute('visibility', 'visible');
    marca.children[0].setAttribute('x1', x(mes));
    marca.children[0].setAttribute('x2', x(mes));
    marca.children[1].setAttribute('cx', x(mes));
    marca.children[1].setAttribute('cy', y(hoje));
    marca.children[2].setAttribute('cx', x(mes));
    dica.textContent = `Contemplação no mês ${mes}\nConsórcio: ${reais(hoje)}\nFinanciamento: ${reais(financiamento.hoje)}`;
    dica.hidden = false;
    const { width, height } = dica.getBoundingClientRect();
    dica.style.left = `${Math.max(8, Math.min(e.clientX - width / 2, innerWidth - width - 8))}px`;
    dica.style.top = `${Math.max(8, e.clientY - height - 14)}px`;
  });
  const sair = () => {
    dica.hidden = true;
    marca.setAttribute('visibility', 'hidden');
  };
  desenho.addEventListener('pointerleave', sair);
  sair();
  caixa.replaceChildren(desenho);
}

// 1, 2, 2,5 ou 5 vezes uma potência de dez.
function passoRedondo(bruto) {
  const potencia = 10 ** Math.floor(Math.log10(Math.max(bruto, 1)));
  return potencia * [1, 2, 2.5, 5, 10].find((m) => m * potencia >= bruto);
}
