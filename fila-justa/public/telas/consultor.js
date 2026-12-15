import { api } from '../api.js';
import { SEGMENTOS, botao, el, hora, telefone } from '../elementos.js';

export function telaConsultor(agir) {
  let contagem;
  const pedir = (lead, acao) => () => agir(() => api(`leads/${lead.id}/${acao}`, { metodo: 'POST' }));

  function oferta(lead) {
    const tempo = el('b');
    const fim = Date.parse(lead.responder_ate);
    const mostrar = () => {
      const segundos = Math.max(0, Math.ceil((fim - Date.now()) / 1_000));
      tempo.textContent = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
    };
    mostrar();
    return {
      mostrar,
      no: el('li', {},
        el('div', {},
          el('h3', {}, SEGMENTOS[lead.segmento]),
          el('p', { className: 'apoio' }, `${lead.origem}, chegou às ${hora(lead.recebido_em)}. O nome e o telefone aparecem depois de aceitar.`)),
        el('p', { className: 'prazo' }, tempo, ' para responder'),
        el('div', { className: 'acoes' },
          botao('Aceitar', pedir(lead, 'aceitar'), 'principal'),
          botao('Passar adiante', pedir(lead, 'passar')))),
    };
  }

  function desenhar(tela, leads) {
    const ofertas = leads.filter((l) => l.situacao === 'oferecido').map(oferta);
    const aceitos = leads.filter((l) => l.situacao === 'aceito');
    clearInterval(contagem);
    contagem = setInterval(() => ofertas.forEach((o) => o.mostrar()), 1_000);

    tela.replaceChildren(
      el('h1', {}, 'Meus leads'),
      el('h2', {}, 'Esperando você'),
      ofertas.length
        ? el('ul', { className: 'ofertas' }, ...ofertas.map((o) => o.no))
        : el('p', { className: 'apoio' }, 'Nenhum lead novo. Esta página se atualiza sozinha.'),
      el('h2', {}, `Em atendimento: ${aceitos.length}`),
      aceitos.length
        ? el('ul', { className: 'lista' }, ...aceitos.map((l) => el('li', {},
          el('div', {}, el('b', {}, l.nome), el('p', { className: 'apoio' }, `${SEGMENTOS[l.segmento]}, ${l.origem}`)),
          el('a', { href: `tel:+55${l.telefone}` }, telefone(l.telefone)),
          botao('Encerrar', pedir(l, 'encerrar')))))
        : el('p', { className: 'apoio' }, 'Os leads que você aceitar ficam aqui.'));
  }
  return { rota: 'meus-leads', desenhar };
}
