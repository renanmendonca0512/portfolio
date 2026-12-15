import { api } from '../api.js';
import { botao, decimal, el, svg } from '../elementos.js';

const CONCLUSOES = {
  melhorou: 'Quem fez a trilha cresceu mais do que quem não fez, além do que o acaso explicaria.',
  piorou: 'Quem fez a trilha cresceu menos do que quem não fez, além do que o acaso explicaria.',
  incerto: 'A diferença entre os grupos cabe na margem de erro. Não dá para dizer que a trilha mudou as vendas.',
};

export async function telaResultado() {
  const trilhas = (await api('admin/trilhas')).filter((t) => t.publicada_em);
  if (!trilhas.length) return el('div', {}, el('h1', {}, 'Resultado'), el('p', {}, 'Nenhuma trilha publicada ainda.'));
  const area = el('div', { className: 'resultado' });
  const escolha = el('select', { onchange: carregar }, ...trilhas.map((t) => el('option', { value: t.id }, t.titulo)));
  const sql = el('pre', { hidden: true });

  async function carregar() {
    const pedida = escolha.value;
    try {
      const r = await api(`admin/resultado/${pedida}`);
      if (pedida === escolha.value) area.replaceChildren(...desenhar(r));
    } catch (erro) {
      area.replaceChildren(el('p', { className: 'erro' }, erro.message));
    }
  }
  await carregar();

  return el('div', {},
    el('h1', {}, 'A trilha mudou as vendas?'),
    el('label', { className: 'filtro' }, 'Trilha ', escolha),
    area,
    el('h2', {}, 'Como ler'),
    el('ul', { className: 'leitura marcadores' },
      el('li', {}, 'Cada pessoa que concluiu é comparada, nas mesmas datas, com quem ainda não tinha concluído. Se o mercado subiu, subiu para os dois grupos.'),
      el('li', {}, 'Ninguém foi sorteado para fazer o curso. Quem decide estudar pode já ser mais dedicado, e isso a conta não separa.'),
      el('li', {}, 'Para ter certeza, o caminho é liberar a trilha para metade da equipe, por sorteio, e comparar depois.')),
    botao('Ver SQL', async (evento) => {
      if (!sql.textContent) sql.textContent = await api('admin/resultado.sql');
      sql.hidden = !sql.hidden;
      evento.target.textContent = sql.hidden ? 'Ver SQL' : 'Esconder SQL';
    }),
    sql);
}

function desenhar({ dias, fizeram, outros, diferenca, margem, conclusao }) {
  if (conclusao === 'poucas_pessoas') {
    return [el('p', { className: 'veredito' },
      `Ainda não dá para avaliar: ${fizeram.pessoas} pessoas têm ${dias} dias de vendas antes e depois da conclusão. São necessárias pelo menos 10 em cada grupo.`)];
  }
  const sinal = (n) => `${n >= 0 ? '+' : '−'}${decimal(Math.abs(n))}`;
  const linha = (nome, g) => el('tr', {}, el('td', {}, nome),
    ...[g.pessoas, decimal(g.antes), decimal(g.depois), sinal(g.variacao)].map((v) => el('td', { className: 'num' }, String(v))));
  return [
    el('p', { className: 'veredito' }, CONCLUSOES[conclusao]),
    el('div', { className: 'lado-a-lado' },
      inclinacao(fizeram, outros),
      el('div', {},
        el('div', { className: 'rolagem' }, el('table', {},
          el('thead', {}, el('tr', {}, ...['Grupo', 'Pessoas', 'Antes', 'Depois', 'Variação'].map((t, i) =>
            el('th', { scope: 'col', className: i ? 'num' : '' }, t)))),
          el('tbody', {}, linha('Fizeram', fizeram), linha('Não fizeram', outros)))),
        el('p', { className: 'diferenca' }, el('b', {}, sinal(diferenca)), ` vendas por pessoa de diferença, com margem de ${decimal(margem)} para mais ou para menos`),
        el('p', { className: 'apoio' }, `Média de vendas por pessoa em ${dias} dias. Margem de 95%.`))),
  ];
}

// Duas linhas ligando o antes ao depois. A escala começa no zero.
function inclinacao(fizeram, outros) {
  const L = 420, A = 260, x1 = 60, x2 = 290, base = 220, topo = 24;
  const teto = Math.max(fizeram.antes, fizeram.depois, outros.antes, outros.depois);
  const y = (v) => base - (v / teto) * (base - topo);
  // Se os dois finais ficarem colados, afasta os nomes para não se sobreporem.
  const [yf, yo] = [y(fizeram.depois), y(outros.depois)];
  const falta = Math.max(0, 18 - Math.abs(yf - yo)) / 2 * (yf <= yo ? 1 : -1);

  const serie = (g, classe, nome, yNome) => svg('g', { class: classe },
    svg('line', { x1, y1: y(g.antes), x2, y2: y(g.depois) }),
    svg('circle', { cx: x1, cy: y(g.antes), r: 5 }),
    svg('circle', { cx: x2, cy: y(g.depois), r: 5 }),
    svg('text', { x: x2 + 12, y: yNome + 5 }, `${nome} ${decimal(g.depois)}`));
  return svg('svg', {
    viewBox: `0 0 ${L} ${A}`, role: 'img',
    'aria-label': `Vendas por pessoa. Fizeram: de ${decimal(fizeram.antes)} para ${decimal(fizeram.depois)}. Não fizeram: de ${decimal(outros.antes)} para ${decimal(outros.depois)}.`,
  },
  svg('line', { class: 'eixo', x1: x1 - 20, y1: base, x2: x2 + 20, y2: base }),
  svg('text', { class: 'legenda', x: x1, y: base + 22, 'text-anchor': 'middle' }, 'antes'),
  svg('text', { class: 'legenda', x: x2, y: base + 22, 'text-anchor': 'middle' }, 'depois'),
  svg('text', { class: 'legenda', x: x1 - 26, y: base + 5, 'text-anchor': 'end' }, '0'),
  serie(outros, 'outros', 'Não fizeram', yo + falta),
  serie(fizeram, 'fizeram', 'Fizeram', yf - falta));
}
