import { conferir } from '../conferir.js';
import { botao, el, porcento } from '../elementos.js';

export function resultado(estado, guardado) {
  const { sorteada, vencedora, lances, cota, compromisso, semente } = estado;
  const ordem = [...lances].sort((a, b) => b.percentual - a.percentual || a.numero - b.numero);
  const lanceVencedor = lances.find((l) => l.numero === vencedora);
  const provas = el('ul', { className: 'provas', ariaLive: 'polite' });

  async function refazer() {
    const passos = await conferir(estado, guardado);
    provas.replaceChildren(...passos.map(({ ok, texto }) =>
      el('li', { className: ok ? 'certo' : 'errado' }, ok ? texto : `Não confere: ${texto}`)));
  }

  return el('div', {},
    el('dl', { className: 'numeros' },
      el('div', {}, el('dt', {}, 'Contemplada por sorteio'), el('dd', {}, `Cota ${sorteada}`)),
      el('div', {}, el('dt', {}, 'Contemplada por lance'),
        el('dd', {}, vencedora === null ? 'Ninguém' : `Cota ${vencedora}`,
          lanceVencedor && el('small', {}, porcento(lanceVencedor.percentual))))),
    el('h2', {}, 'O sorteio foi justo?'),
    el('p', { className: 'leitura' }, 'Antes dos lances, o servidor publicou um código que o prendia a uma semente secreta. Agora a semente está aberta, e o seu navegador pode refazer a conta inteira.'),
    botao('Conferir o sorteio', refazer, 'principal'),
    provas,
    el('details', {}, el('summary', {}, 'Ver o código e a semente'),
      el('dl', { className: 'valores' },
        el('dt', {}, 'Código publicado antes'), el('dd', {}, compromisso),
        el('dt', {}, 'Semente revelada'), el('dd', {}, semente))),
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
      : el('p', {}, 'Ninguém deu lance.'));
}

function situacao({ numero, simulado }, { sorteada, vencedora, cota }) {
  return [
    numero === vencedora && 'Venceu',
    numero === sorteada && 'Saiu no sorteio, fora da disputa',
    numero === cota && 'Sua cota',
    simulado && 'Simulado',
  ].filter(Boolean).join(', ');
}
