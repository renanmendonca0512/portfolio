import { api } from '../api.js';
import { DIAS, SEGMENTOS, botao, dataHora, el, hora, telefone } from '../elementos.js';
import { abrirPessoa, mostrarSenha } from './pessoa.js';

export function telaGestor(agir) {
  let escolhido = null;
  let equipe = [];
  const detalhe = el('section', { className: 'detalhe', ariaLive: 'polite' });

  async function abrir(id) {
    escolhido = id;
    for (const no of document.querySelectorAll('[data-lead]')) no.setAttribute('aria-pressed', no.dataset.lead === String(id));
    detalhe.replaceChildren(...historia(await api(`leads/${id}`)));
  }

  function historia(lead) {
    const aberto = lead.situacao !== 'encerrado';
    const quem = el('select', { ariaLabel: 'Consultor' }, ...equipe.map((c) => el('option', { value: c.id }, c.nome)));
    return [
      el('h2', {}, lead.nome),
      el('p', { className: 'apoio' }, `${[SEGMENTOS[lead.segmento], lead.origem, telefone(lead.telefone)].filter(Boolean).join(', ')}. Chegou em ${dataHora(lead.recebido_em)}.`),
      !lead.apagado_em && el('div', { className: 'acoes' },
        aberto && quem,
        aberto && botao(lead.situacao === 'aceito' ? 'Passar para esta pessoa' : 'Atribuir direto', () => agir(() =>
          api(`leads/${lead.id}/atribuir`, { metodo: 'POST', corpo: { consultor: Number(quem.value) } }))),
        botao('Apagar dados do cliente', () => apagar(lead))),
      ...lead.decisoes.toReversed().map(decisao),
    ].filter(Boolean);
  }

  function apagar(lead) {
    if (!confirm(`Apagar nome e telefone de ${lead.nome} em todos os leads deste número? Não dá para desfazer.`)) return;
    agir(async () => {
      await api(`leads/${lead.id}/apagar`, { metodo: 'POST' });
      escolhido = null;
    });
  }

  function decisao(d) {
    const titulo = d.feita_por ? `${d.feita_por} atribuiu a ${d.consultor}`
      : d.consultor ? `Oferecido a ${d.consultor}` : 'Ninguém disponível';
    const resposta = {
      aceitou: 'Aceitou', passou: 'Passou adiante', venceu: 'Não respondeu no prazo', retirado: 'Retirado pelo gestor',
    }[d.resposta];
    return el('article', {},
      el('h3', {}, `${hora(d.em)}  ${titulo}`),
      !d.feita_por && d.consultor && el('p', { className: 'apoio' }, resposta ? `${resposta} às ${hora(d.respondida_em)}.` : 'Esperando resposta.'),
      d.avaliacao.length > 0 && el('div', { className: 'rolagem' }, el('table', {},
        el('thead', {}, el('tr', {}, ...['Ordem', 'Consultor', 'Carga com este lead', 'Motivo'].map((t) => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, ...d.avaliacao.map((c) => el('tr', { className: c.posicao ? '' : 'fora' },
          el('td', {}, c.posicao ? `${c.posicao}º` : '-'),
          el('td', {}, c.nome),
          el('td', {}, `${c.abertos + 1} de ${c.limite}, ${Math.round(((c.abertos + 1) / c.limite) * 100)}%`),
          el('td', {}, c.motivos.join('; ') || [c.conhece && 'já atendeu este cliente', c.sem_resposta && 'não respondeu 1 vez'].filter(Boolean).join('; ') || 'disponível')))))));
  }

  function linhaDaEquipe(c) {
    const abertos = c.em_atendimento + c.oferecidos;
    const salvar = (mudanca) => agir(() =>
      api(`consultores/${c.id}`, { metodo: 'PUT', corpo: mudanca }));
    const limite = el('input', { type: 'number', min: 1, max: 200, value: c.limite, ariaLabel: `Limite de ${c.nome}`, onchange: () => salvar({ limite: limite.valueAsNumber }) });
    limite.dataset.foco = `limite-${c.id}`;
    const pausar = botao(c.ativo ? 'Pausar' : 'Ativar', () => salvar({ ativo: !c.ativo }));
    pausar.dataset.foco = `pausar-${c.id}`;
    const editar = botao('Editar', () => abrirPessoa(c, () => agir(() => {})));
    editar.dataset.foco = `editar-${c.id}`;
    const senha = botao('Nova senha', () => {
      if (!confirm(`Gerar uma senha nova para ${c.nome}? A atual deixa de valer na hora.`)) return;
      agir(async () => mostrarSenha(await api(`consultores/${c.id}/senha`, { metodo: 'POST' })));
    });
    senha.dataset.foco = `senha-${c.id}`;
    return el('tr', { className: c.ativo ? '' : 'fora' },
      el('td', {}, el('b', {}, c.nome), el('small', {}, `${c.segmentos.map((s) => SEGMENTOS[s]).join(', ')}. ${expediente(c)}`)),
      el('td', {}, el('meter', { min: 0, max: c.limite, value: abertos, ariaLabel: 'Carga' }), el('small', {}, `${abertos} de ${c.limite}`)),
      el('td', { className: 'num' }, c.encerrados),
      el('td', { className: 'num' }, c.sem_resposta),
      el('td', {}, el('span', { className: 'ajuste' }, limite, pausar, editar, senha)));
  }

  function desenhar(tela, { consultores, leads }) {
    equipe = consultores;
    const cadastrar = botao('Cadastrar consultor', () => abrirPessoa(null, () => agir(() => {})));
    cadastrar.dataset.foco = 'cadastrar';
    const esperando = leads.filter((l) => l.situacao === 'aguardando').length;
    tela.replaceChildren(
      el('h1', {}, 'Fila de leads'),
      el('p', { className: 'erro', hidden: !esperando }, esperando === 1 ? '1 lead sem ninguém disponível.' : `${esperando} leads sem ninguém disponível.`),
      el('h2', {}, 'Equipe'),
      el('div', { className: 'rolagem' }, el('table', {},
        el('thead', {}, el('tr', {}, ...['Consultor', 'Carga', 'Encerrados', 'Sem resposta', 'Limite'].map((t, i) =>
          el('th', { scope: 'col', className: i === 2 || i === 3 ? 'num' : '' }, t)))),
        el('tbody', {}, ...consultores.map(linhaDaEquipe)))),
      el('p', { className: 'acoes' }, cadastrar),
      el('div', { className: 'leads-e-detalhe' },
        el('section', {},
          el('h2', {}, 'Leads'),
          leads.length
            ? el('ul', { className: 'leads' }, ...leads.map((l) => {
              const no = botao('', () => agir(() => abrir(l.id)));
              no.append(el('b', {}, l.nome), el('span', {}, descrever(l)), el('small', {}, hora(l.recebido_em)));
              no.dataset.lead = l.id;
              no.dataset.foco = `lead-${l.id}`;
              no.setAttribute('aria-pressed', l.id === escolhido);
              return el('li', {}, no);
            }))
            : el('p', { className: 'apoio' }, 'Nenhum lead ainda. Rode "npm run simular" para enviar alguns.')),
        detalhe));
    if (escolhido) abrir(escolhido).catch(() => {});
    else detalhe.replaceChildren(el('p', { className: 'apoio' }, 'Escolha um lead para ver por que ele foi para cada pessoa.'));
  }
  return { rota: 'painel', desenhar };
}

const descrever = ({ situacao, consultor }) => ({
  aguardando: 'Sem ninguém disponível',
  oferecido: `Esperando ${consultor}`,
  aceito: `Com ${consultor}`,
  encerrado: `Encerrado por ${consultor}`,
}[situacao]);

function expediente({ dias, entra, sai }) {
  // "seg a sex" só se forem dias seguidos; senão, um por um.
  const seguidos = dias.length > 2 && dias.at(-1) - dias[0] === dias.length - 1;
  const nomes = dias.length === 7 ? 'Todos os dias' : seguidos ? `${DIAS[dias[0]]} a ${DIAS[dias.at(-1)]}` : dias.map((d) => DIAS[d]).join(', ');
  return `${nomes}, ${entra} às ${sai}`;
}
