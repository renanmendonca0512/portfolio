import { api } from '../api.js';
import { botao, data, el } from '../elementos.js';

export async function telaEdicao() {
  const trilhas = await api('admin/trilhas');
  return el('div', {},
    el('h1', {}, 'Conteúdo'),
    el('p', { className: 'apoio' }, 'Rascunhos podem mudar. Depois de publicada, a trilha não muda mais, para as notas continuarem comparáveis.'),
    el('p', {}, el('a', { href: '#/edicao/nova', className: 'botao' }, 'Nova trilha')),
    el('ul', { className: 'lista-simples' }, ...trilhas.map((t) => el('li', {},
      el('a', { href: `#/edicao/${t.id}` }, t.titulo),
      el('small', {}, t.publicada_em ? `Publicada em ${data(t.publicada_em)}` : 'Rascunho')))));
}

export async function telaEditar(contexto, id) {
  const nova = id === 'nova';
  const trilha = nova ? { titulo: '', descricao: '', aulas: [{}], questoes: [{}] } : await api(`admin/trilhas/${id}`);
  const travada = Boolean(trilha.publicada_em);
  const aulas = el('div', {}, ...trilha.aulas.map(blocoDaAula));
  const questoes = el('div', {}, ...trilha.questoes.map(blocoDaQuestao));
  const aviso = el('p', { role: 'status' });

  const formulario = el('form', { className: 'leitura edicao', noValidate: true },
    el('fieldset', { disabled: travada },
      campo('Título', 'titulo', trilha.titulo, 100),
      campo('Descrição', 'descricao', trilha.descricao, 300),
      el('h2', {}, 'Aulas'), aulas,
      !travada && botao('Acrescentar aula', () => adicionar(aulas, blocoDaAula({}))),
      el('h2', {}, 'Questões'), questoes,
      !travada && botao('Acrescentar questão', () => adicionar(questoes, blocoDaQuestao({})))),
    aviso,
    !travada && el('div', { className: 'acoes' },
      el('button', { className: 'principal' }, 'Salvar rascunho'),
      !nova && botao('Publicar', publicar),
      !nova && botao('Excluir', excluir)));

  const retrato = () => JSON.stringify(ler(formulario));
  let salvo = retrato();
  contexto.podeSair = () => !contexto.podeSair.temMudanca() || confirm('Sair sem salvar as mudanças?');
  contexto.podeSair.temMudanca = () => retrato() !== salvo;

  async function tentar(fazer) {
    aviso.className = '';
    aviso.textContent = '';
    try {
      await fazer();
    } catch (erro) {
      aviso.className = 'erro';
      aviso.textContent = erro.message;
    }
  }
  async function salvar() {
    const corpo = ler(formulario);
    const { id: criada } = nova
      ? await api('admin/trilhas', { metodo: 'POST', corpo })
      : await api(`admin/trilhas/${id}`, { metodo: 'PUT', corpo });
    salvo = JSON.stringify(corpo);
    if (nova) location.hash = `#/edicao/${criada}`;
    else aviso.textContent = 'Rascunho salvo.';
  }
  function publicar() {
    if (!confirm('Publicar para todos os consultores? Depois disso a trilha não muda mais.')) return;
    tentar(async () => {
      await salvar();
      await api(`admin/trilhas/${id}/publicar`, { metodo: 'POST' });
      location.hash = '#/edicao';
    });
  }
  function excluir() {
    if (!confirm('Excluir este rascunho? Não dá para desfazer.')) return;
    tentar(async () => {
      await api(`admin/trilhas/${id}`, { metodo: 'DELETE' });
      salvo = retrato();
      location.hash = '#/edicao';
    });
  }
  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    tentar(salvar);
  });

  return el('div', {},
    el('p', {}, el('a', { href: '#/edicao' }, 'Todo o conteúdo')),
    el('h1', {}, nova ? 'Nova trilha' : trilha.titulo),
    travada && el('p', { className: 'apoio' }, `Publicada em ${data(trilha.publicada_em)}. Só leitura.`),
    formulario);
}

// ---- blocos do formulário ----

function campo(rotulo, nome, valor = '', maximo, linhas = 0) {
  const entrada = linhas
    ? el('textarea', { name: nome, value: valor, maxLength: maximo, rows: linhas })
    : el('input', { name: nome, value: valor, maxLength: maximo });
  return el('label', {}, rotulo, entrada);
}

const remover = (evento) => evento.target.closest('.bloco').remove();

function adicionar(lista, bloco) {
  lista.append(bloco);
  bloco.querySelector('input, textarea').focus();
}

const blocoDaAula = ({ titulo, texto }) => el('div', { className: 'bloco aula-editavel' },
  campo('Título da aula', 'titulo', titulo, 100),
  campo('Texto (deixe uma linha em branco entre parágrafos)', 'texto', texto, 10_000, 8),
  botao('Remover aula', remover));

let grupos = 0;
function blocoDaQuestao({ enunciado, explicacao, alternativas = ['', '', ''], correta }) {
  const grupo = `correta-${++grupos}`;
  return el('div', { className: 'bloco questao-editavel' },
    campo('Pergunta', 'enunciado', enunciado, 500),
    el('fieldset', {},
      el('legend', {}, 'Alternativas (marque a certa)'),
      ...alternativas.map((texto, i) => el('div', { className: 'alternativa' },
        el('input', { type: 'radio', name: grupo, checked: i === correta, ariaLabel: `Alternativa ${i + 1} é a certa` }),
        el('input', { name: 'alternativa', value: texto, maxLength: 300, ariaLabel: `Alternativa ${i + 1}` })))),
    campo('Explicação (aparece para quem for aprovado)', 'explicacao', explicacao, 500),
    botao('Remover questão', remover));
}

function ler(formulario) {
  const valor = (bloco, nome) => bloco.querySelector(`[name="${nome}"]`).value;
  return {
    titulo: valor(formulario, 'titulo'),
    descricao: valor(formulario, 'descricao'),
    aulas: [...formulario.querySelectorAll('.aula-editavel')].map((b) => ({ titulo: valor(b, 'titulo'), texto: valor(b, 'texto') })),
    questoes: [...formulario.querySelectorAll('.questao-editavel')].map((b) => ({
      enunciado: valor(b, 'enunciado'),
      explicacao: valor(b, 'explicacao'),
      alternativas: [...b.querySelectorAll('[name="alternativa"]')].map((a) => a.value),
      correta: [...b.querySelectorAll('[type="radio"]')].findIndex((r) => r.checked),
    })),
  };
}
