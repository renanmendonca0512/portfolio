import { api } from '../api.js';
import { data, el } from '../elementos.js';

export async function telaEquipe({ eu }) {
  const { trilhas, pessoas, dificeis } = await api('equipe');
  const corpo = el('tbody');
  const filtro = el('select', { onchange: () => listar(filtro.value) },
    el('option', { value: '' }, 'Todos'),
    ...trilhas.map((t) => el('option', { value: t.id }, `Quem falta concluir ${t.titulo}`)));

  function listar(trilha) {
    const visiveis = pessoas.filter((p) => !trilha || !p.trilhas.find((t) => t.trilha_id === Number(trilha)).concluida_em);
    corpo.replaceChildren(...visiveis.map((p) => el('tr', {},
      el('td', {}, p.nome), eu.perfil === 'admin' && el('td', {}, p.unidade), ...p.trilhas.map(celula))));
  }
  listar('');

  return el('div', {},
    el('h1', {}, eu.unidade ? `Equipe ${eu.unidade}` : 'Equipe'),
    el('dl', { className: 'numeros' }, ...trilhas.map((t, i) => {
      const feitas = pessoas.filter((p) => p.trilhas[i].concluida_em).length;
      return el('div', {}, el('dt', {}, t.titulo), el('dd', {}, `${feitas} de ${pessoas.length}`, el('small', {}, 'concluíram')));
    })),
    el('h2', {}, 'Onde a equipe mais erra'),
    el('p', { className: 'apoio' }, 'Conta só a primeira tentativa de cada pessoa. Bom ponto de partida para a próxima reunião.'),
    dificeis.length
      ? el('ol', { className: 'dificeis' }, ...dificeis.map((q) => el('li', {},
        el('b', {}, `${Math.round((q.erros / q.respostas) * 100)}%`),
        el('div', {}, el('p', {}, q.enunciado),
          el('small', {}, `${q.trilha}: ${q.erros} de ${q.respostas} erraram. Resposta errada mais comum: "${q.erro_comum}"`)))))
      : el('p', {}, 'Ninguém errou ainda.'),
    el('h2', {}, 'Andamento'),
    el('label', { className: 'filtro' }, 'Mostrar ', filtro),
    el('div', { className: 'rolagem' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Consultor'),
        eu.perfil === 'admin' && el('th', { scope: 'col' }, 'Unidade'),
        ...trilhas.map((t) => el('th', { scope: 'col' }, t.titulo)))),
      corpo)));
}

function celula({ aulas, lidas, tentativas, concluida_em: concluida }) {
  if (concluida) return el('td', { className: 'feito' }, `✓ ${data(concluida)}`);
  if (tentativas) return el('td', { className: 'atencao' }, `Reprovou ${tentativas}×`);
  if (lidas) return el('td', {}, lidas === aulas ? 'Falta o quiz' : `${lidas} de ${aulas} aulas`);
  return el('td', { className: 'vazio' }, 'Não começou');
}
