import { conferir } from '../conferir.js';
import { botao, el, porcento } from '../elementos.js';
import { enderecoDaRodada } from '../sorteio.js';

export function resultado(estado, guardado) {
  const { sorteada, vencedora, lances, rodada, numero_publico: publico } = estado;
  const lanceVencedor = lances.find((l) => l.numero === vencedora);
  const provas = el('ul', { className: 'provas', ariaLive: 'polite' });

  async function refazer() {
    const passos = await conferir(estado, guardado);
    provas.replaceChildren(...passos.map(({ ok, texto }) =>
      el('li', { className: ok === null ? 'sem-prova' : ok ? 'certo' : 'errado' }, ok === false ? `Não confere: ${texto}` : texto)));
  }

  return el('div', {},
    el('dl', { className: 'numeros' },
      el('div', {}, el('dt', {}, 'Contemplada por sorteio'), el('dd', {}, `Cota ${sorteada}`)),
      el('div', {}, el('dt', {}, 'Contemplada por lance'),
        el('dd', {}, vencedora === null ? 'Ninguém' : `Cota ${vencedora}`,
          lanceVencedor && el('small', {}, porcento(lanceVencedor.percentual))))),
    el('h2', {}, 'O sorteio foi justo?'),
    el('p', { className: 'leitura' }, 'O sorteio usa um número público, gerado em conjunto por várias organizações. Ele só nasceu depois que os lances fecharam e apareceram para todos. O seu navegador pode buscar esse número na fonte e refazer a conta inteira.'),
    botao('Conferir o sorteio', refazer, 'principal'),
    provas,
    el('details', {}, el('summary', {}, 'Ver o número público'),
      el('dl', { className: 'valores' },
        el('dt', {}, 'Rodada, anunciada na abertura'), el('dd', {}, rodada),
        el('dt', {}, 'Número'), el('dd', {}, publico),
        el('dt', {}, 'Fonte'), el('dd', {}, el('a', { href: enderecoDaRodada(rodada), target: '_blank', rel: 'noreferrer' }, 'api.drand.sh')))),
    ...tabelaDeLances(estado));
}

// Entre o fim dos lances e o número público.
export function apuracao({ rodada, ...estado }, relogio) {
  return [
    el('p', { className: 'leitura' }, `Lances fechados. A sorteada sai do número público da rodada ${rodada}, que ainda não existe. Ele nasce em:`),
    relogio.no,
    el('p', { className: 'apoio' }, 'Se a internet do servidor falhar, a assembleia espera. A rodada já está marcada e não muda.'),
    ...tabelaDeLances(estado),
  ];
}

function tabelaDeLances(estado) {
  const { lances, cota } = estado;
  const ordem = [...lances].sort((a, b) => b.percentual - a.percentual || a.numero - b.numero);
  return [
    el('h2', {}, 'Lances'),
    ordem.length
      ? el('div', { className: 'rolagem' }, el('table', {},
        el('thead', {}, el('tr', {},
          el('th', { scope: 'col' }, 'Cota'),
          el('th', { scope: 'col', className: 'num' }, 'Lance'),
          el('th', { scope: 'col' }, 'Situação'))),
        el('tbody', {}, ...ordem.map((l) => el('tr', { className: l.numero === cota ? 'minha' : '' },
          el('td', {}, l.numero),
          el('td', { className: 'num' }, porcento(l.percentual)),
          el('td', {}, situacao(l, estado)))))))
      : el('p', {}, 'Ninguém deu lance.'),
  ];
}

function situacao({ numero, simulado }, { sorteada, vencedora, cota }) {
  return [
    numero === vencedora && 'Venceu',
    numero === sorteada && 'Saiu no sorteio, fora da disputa',
    numero === cota && 'Sua cota',
    simulado && 'Simulado',
  ].filter(Boolean).join(', ');
}
