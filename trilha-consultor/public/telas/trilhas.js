import { api } from '../api.js';
import { botao, data, el, paragrafos } from '../elementos.js';

export async function telaTrilhas({ eu }) {
  const trilhas = await api('trilhas');
  const feitas = trilhas.filter((t) => t.concluida_em).length;
  return el('div', {},
    el('h1', {}, `Olá, ${eu.nome.split(' ')[0]}`),
    el('p', { className: 'apoio' }, `Você concluiu ${feitas} de ${trilhas.length} trilhas.`),
    el('ol', { className: 'lista-trilhas' }, ...trilhas.map((t) =>
      el('li', { className: t.concluida_em ? 'feita' : '' },
        el('h2', {}, el('a', { href: `#/trilhas/${t.id}` }, t.titulo)),
        el('p', {}, t.descricao),
        el('p', { className: 'apoio' }, situacao(t))))));
}

function situacao({ aulas, lidas, questoes, concluida_em: concluida }) {
  if (concluida) return `Concluída em ${data(concluida)}`;
  if (lidas === aulas) return `Aulas lidas. Falta o quiz, com ${questoes} questões.`;
  return lidas ? `${lidas} de ${aulas} aulas lidas` : `${aulas} aulas e um quiz`;
}

export async function telaTrilha(_, id) {
  const area = el('div', { className: 'leitura' });
  async function desenhar() {
    const trilha = await api(`trilhas/${id}`);
    const proxima = trilha.aulas.find((a) => !a.lida);
    area.replaceChildren(
      el('p', {}, el('a', { href: '#/trilhas' }, 'Todas as trilhas')),
      el('h1', {}, trilha.titulo),
      el('p', { className: 'apoio' }, trilha.descricao),
      ...trilha.aulas.map((aula, i) => cartaoDaAula(aula, i, aula === proxima, desenhar)),
      quiz(trilha, desenhar),
    );
  }
  await desenhar();
  return area;
}

function cartaoDaAula(aula, i, aberta, atualizar) {
  const erro = el('p', { className: 'erro', role: 'alert' });
  return el('details', { open: aberta, className: 'aula' },
    el('summary', {}, el('span', {}, `${i + 1}. ${aula.titulo}`), el('small', {}, aula.lida ? 'Lida' : '')),
    ...paragrafos(aula.texto),
    erro,
    !aula.lida && botao('Marcar como lida', async (evento) => {
      evento.target.disabled = true;
      try {
        await api(`aulas/${aula.id}/lida`, { metodo: 'POST' });
        await atualizar();
      } catch (e) {
        erro.textContent = e.message;
        evento.target.disabled = false;
      }
    }, 'principal'));
}

function quiz({ id, quiz: questoes, tentativas, nota_minima: minima }, atualizar) {
  const titulo = el('h2', {}, 'Quiz');
  const aprovada = tentativas.find((t) => t.aprovado);
  if (aprovada) {
    return el('section', {}, titulo,
      el('p', {}, `Trilha concluída em ${data(aprovada.em)}, com ${aprovada.acertos} de ${aprovada.total} acertos.`));
  }
  if (!questoes) return el('section', {}, titulo, el('p', { className: 'apoio' }, 'Abre depois que você ler todas as aulas.'));

  const erro = el('p', { className: 'erro', role: 'alert' });
  const enviar = el('button', { className: 'principal' }, 'Enviar respostas');
  const formulario = el('form', {}, ...questoes.map((q, i) =>
    el('fieldset', { id: `questao-${q.id}` },
      el('legend', {}, `${i + 1}. ${q.enunciado}`),
      ...q.alternativas.map((a) => el('label', {},
        el('input', { type: 'radio', name: q.id, value: a.id, required: true }), a.texto)))),
  erro, enviar);

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    enviar.disabled = true;
    erro.textContent = '';
    const respostas = [...new FormData(formulario)].map(([questao, alternativa]) => ({
      questao: Number(questao), alternativa: Number(alternativa),
    }));
    try {
      const correcao = await api(`trilhas/${id}/respostas`, { metodo: 'POST', corpo: { respostas } });
      mostrarCorrecao(formulario, correcao, atualizar);
    } catch (e) {
      erro.textContent = e.message;
      enviar.disabled = false;
    }
  });
  return el('section', {}, titulo,
    el('p', { className: 'apoio' }, `Para concluir, acerte pelo menos ${Math.ceil(questoes.length * minima)} de ${questoes.length}. São até 3 tentativas por dia.`),
    formulario);
}

function mostrarCorrecao(formulario, { acertos, total, aprovado, questoes }, atualizar) {
  for (const { questao, acertou, explicacao } of questoes) {
    const campo = formulario.querySelector(`#questao-${questao}`);
    campo.disabled = true;
    campo.append(el('p', { className: acertou ? 'certo' : 'errado' },
      acertou ? '✓ Certo.' : '✗ Errado.', explicacao ? ` ${explicacao}` : ''));
  }
  const aviso = el('div', { className: 'resumo', tabIndex: -1 },
    el('h3', {}, aprovado ? `Trilha concluída: ${acertos} de ${total}` : `Ainda não: ${acertos} de ${total}`),
    el('p', {}, aprovado ? 'As explicações estão em cada questão.' : 'Releia as aulas das questões que errou e tente de novo.'),
    aprovado ? el('a', { href: '#/trilhas' }, 'Ver as outras trilhas') : botao('Tentar de novo', atualizar, 'principal'));
  formulario.querySelector('button').replaceWith(aviso);
  aviso.focus();
}
