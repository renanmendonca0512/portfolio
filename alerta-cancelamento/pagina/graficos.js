import { el, inteiro, porcento, svg } from './elementos.js';

const dica = document.querySelector('#dica');

function mostrarDica(texto, x, y) {
  dica.textContent = texto;
  dica.hidden = false;
  const { width, height } = dica.getBoundingClientRect();
  dica.style.left = `${Math.max(8, Math.min(x - width / 2, innerWidth - width - 8))}px`;
  dica.style.top = `${Math.max(8, y - height - 12)}px`;
}
const esconderDica = () => { dica.hidden = true; };

// Curva de alcance: cotas contatadas no eixo de baixo, cancelamentos alcançados no outro.
export function graficoDeAlcance({ modelo, regra }, cancelamentos) {
  const L = 760, A = 330, esquerda = 48, direita = 150, topo = 12, base = A - 44;
  const total = modelo.length - 1;
  const x = (n) => esquerda + (n / total) * (L - esquerda - direita);
  const y = (v) => base - (v / cancelamentos) * (base - topo);
  const caminho = (serie) => serie.map((v, n) => (n % 10 === 0 || n === total ? `${x(n).toFixed(1)},${y(v).toFixed(1)}` : null))
    .filter(Boolean).join(' ');

  const marca = svg('g', { class: 'marca' },
    svg('line', { y1: topo, y2: base }),
    svg('circle', { r: 4.5, class: 'modelo' }),
    svg('circle', { r: 4.5, class: 'regra' }));
  const desenho = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': 'Cancelamentos alcançados conforme a quantidade de contatos. Os números estão acima do gráfico.' });

  for (const parte of [0, 0.25, 0.5, 0.75, 1]) {
    desenho.append(
      svg('line', { class: 'grade', x1: esquerda, x2: L - direita, y1: y(parte * cancelamentos), y2: y(parte * cancelamentos) }),
      svg('text', { x: esquerda - 8, y: y(parte * cancelamentos) + 5, 'text-anchor': 'end' }, porcento(parte)));
  }
  for (let n = 0; n <= total; n += 300) {
    desenho.append(svg('text', { x: x(n), y: base + 20, 'text-anchor': 'middle' }, inteiro(n)));
  }
  desenho.append(
    svg('text', { x: (esquerda + L - direita) / 2, y: A - 4, 'text-anchor': 'middle' }, 'cotas contatadas'),
    svg('line', { class: 'acaso', x1: x(0), y1: y(0), x2: x(total), y2: y(cancelamentos) }),
    svg('polyline', { class: 'linha regra', points: caminho(regra) }),
    svg('polyline', { class: 'linha modelo', points: caminho(modelo) }),
    marca,
    // As três linhas terminam juntas em 100%, por isso a legenda fica ao lado.
    ...[['modelo', 'Modelo'], ['regra', 'Quem mais atrasou'], ['acaso', 'Sem critério']].flatMap(([classe, nome], i) => [
      svg('line', { class: classe === 'acaso' ? 'acaso' : `linha ${classe}`, x1: L - 138, x2: L - 120, y1: 90 + i * 26, y2: 90 + i * 26 }),
      svg('text', { class: 'legenda', x: L - 113, y: 95 + i * 26 }, nome)]));

  function marcar(n) {
    marca.children[0].setAttribute('x1', x(n));
    marca.children[0].setAttribute('x2', x(n));
    [modelo, regra].forEach((serie, i) => {
      marca.children[i + 1].setAttribute('cx', x(n));
      marca.children[i + 1].setAttribute('cy', y(serie[n]));
    });
  }
  desenho.addEventListener('pointermove', (evento) => {
    const caixa = desenho.getBoundingClientRect();
    const posicao = ((evento.clientX - caixa.left) / caixa.width) * L;
    const n = Math.round(((posicao - esquerda) / (L - esquerda - direita)) * total);
    if (n < 0 || n > total) return esconderDica();
    mostrarDica(
      `${inteiro(n)} contatos\nModelo: ${inteiro(modelo[n])} cancelamentos\nQuem mais atrasou: ${inteiro(regra[n])}\nSem critério: ${inteiro((n / total) * cancelamentos)}`,
      evento.clientX, evento.clientY);
  });
  desenho.addEventListener('pointerleave', esconderDica);
  return { no: desenho, marcar };
}

export function graficoDeCalibracao(faixas) {
  const L = 520, A = 400, esquerda = 52, topo = 10, base = A - 48, teto = 0.7;
  const x = (v) => esquerda + (v / teto) * (L - esquerda - 10);
  const y = (v) => base - (v / teto) * (base - topo);
  const desenho = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'group', 'aria-label': 'Chance prevista e parte que cancelou, em dez grupos' });
  for (const v of [0, 0.2, 0.4, 0.6]) {
    desenho.append(
      svg('line', { class: 'grade', x1: esquerda, x2: L - 10, y1: y(v), y2: y(v) }),
      svg('text', { x: esquerda - 8, y: y(v) + 5, 'text-anchor': 'end' }, porcento(v)),
      svg('text', { x: x(v), y: base + 20, 'text-anchor': 'middle' }, porcento(v)));
  }
  desenho.append(
    svg('line', { class: 'acaso', x1: x(0), y1: y(0), x2: x(teto), y2: y(teto) }),
    svg('text', { x: (esquerda + L) / 2, y: A - 6, 'text-anchor': 'middle' }, 'chance prevista'),
    svg('text', { transform: `translate(13 ${(topo + base) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, 'cancelaram de fato'),
    ...faixas.map(({ total, previsto, observado }) => {
      const texto = `Previsto: ${porcento(previsto, 1)}\nCancelaram: ${porcento(observado, 1)}\n${total} cotas`;
      const ponto = svg('g', { class: 'ponto', tabindex: 0, role: 'img', 'aria-label': texto },
        svg('circle', { class: 'alvo', cx: x(previsto), cy: y(observado), r: 14 }),
        svg('circle', { class: 'modelo', cx: x(previsto), cy: y(observado), r: 5 }));
      const mostrar = () => {
        const c = ponto.getBoundingClientRect();
        mostrarDica(texto, c.left + c.width / 2, c.top + 8);
      };
      for (const evento of ['pointerenter', 'focus']) ponto.addEventListener(evento, mostrar);
      for (const evento of ['pointerleave', 'blur']) ponto.addEventListener(evento, esconderDica);
      return ponto;
    }));
  return desenho;
}

// Barras que saem do meio: para a direita aumentam o risco, para a esquerda diminuem.
export function barrasDeMotivo(partes) {
  const maior = Math.max(...partes.map((p) => Math.abs(p.valor)));
  return el('ul', { className: 'motivos' }, ...partes.map(({ texto, valor }) => {
    const barra = el('i', { className: valor > 0 ? 'sobe' : 'desce' });
    barra.style.width = `${(Math.abs(valor) / maior) * 50}%`;
    return el('li', {}, el('span', {}, texto), el('div', { className: 'trilho' }, barra));
  }));
}
