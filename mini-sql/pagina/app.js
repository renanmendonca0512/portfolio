import { decodificar, nomeDaTabela } from '../src/csv.js';
import { EXEMPLOS } from './exemplos.js';
import { MotorRemoto } from './motor-remoto.js';
import { abas } from './visoes.js';
import { el } from './elementos.js';

const $ = (seletor) => document.querySelector(seletor);
const TAMANHO_MAXIMO = 50 * 1024 * 1024;
const motor = new MotorRemoto();
const editor = $('#sql');
let resultado = null;
let abaAtual = 'resultado';
let rodando = false;

// ---- tabelas ----

async function adicionarTabela(arquivo, texto) {
  const nome = nomeDaTabela(arquivo);
  const { colunas, total } = await motor.carregar(nome, texto);
  const item = el('details', { id: `tabela-${nome}` },
    el('summary', {}, el('strong', {}, nome), ` ${total.toLocaleString('pt-BR')} linhas`),
    el('ul', {}, ...colunas.map((c) => el('li', {}, c.nome, el('small', {}, c.tipo)))),
  );
  const anterior = document.getElementById(item.id);
  if (anterior) anterior.replaceWith(item);
  else $('#tabelas').append(item);
  return nome;
}

async function abrirArquivos(arquivos) {
  limparErro();
  for (const arquivo of arquivos) {
    try {
      if (arquivo.size > TAMANHO_MAXIMO) throw new Error('o limite é de 50 MB.');
      const nome = await adicionarTabela(arquivo.name, decodificar(new Uint8Array(await arquivo.arrayBuffer())));
      document.getElementById(`tabela-${nome}`).open = true;
      $('#situacao').textContent = `Tabela ${nome} pronta.`;
    } catch (erro) {
      mostrarErro({ mensagem: `${arquivo.name}: ${erro.mensagem ?? erro.message}` });
    }
  }
}

// ---- consulta ----

async function rodar() {
  if (rodando) return motor.cancelar();
  limparErro();
  marcarRodando(true);
  try {
    resultado = await motor.executar(editor.value);
    const { total, linhas, ms } = resultado;
    const cortado = total > linhas.length ? `, mostrando ${linhas.length}` : '';
    $('#situacao').textContent = `${total.toLocaleString('pt-BR')} ${total === 1 ? 'linha' : 'linhas'}${cortado} em ${ms.toFixed(0)} ms`;
    $('#csv').hidden = false;
    $('#saida').hidden = false;
    mostrarAba(abaAtual);
  } catch (erro) {
    $('#situacao').textContent = '';
    $('#csv').hidden = true;
    $('#saida').hidden = true;
    mostrarErro(erro);
  } finally {
    marcarRodando(false);
  }
}

function marcarRodando(sim) {
  rodando = sim;
  $('#rodar').textContent = sim ? 'Cancelar' : 'Rodar';
  if (sim) $('#situacao').textContent = 'Rodando…';
}

function mostrarErro({ mensagem, message, local }) {
  $('#erro').replaceChildren(
    el('p', {}, local ? `Linha ${local.linha}, coluna ${local.coluna}: ` : '', mensagem ?? message),
    ...(local ? [el('pre', {}, local.trecho)] : []),
  );
  $('#erro').hidden = false;
  if (local) {
    editor.focus();
    editor.setSelectionRange(local.pos, local.pos);
  }
}
const limparErro = () => { $('#erro').hidden = true; };

// ---- abas ----

function mostrarAba(nome) {
  abaAtual = nome;
  for (const botao of document.querySelectorAll('[data-aba]')) {
    botao.ariaSelected = String(botao.dataset.aba === nome);
    botao.tabIndex = botao.dataset.aba === nome ? 0 : -1;
  }
  $('#explicacao').textContent = abas[nome].explicacao;
  $('#painel').replaceChildren(abas[nome].desenhar(resultado));
}

const botoes = [...document.querySelectorAll('[data-aba]')];
botoes.forEach((botao, i) => {
  botao.addEventListener('click', () => mostrarAba(botao.dataset.aba));
  botao.addEventListener('keydown', (evento) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    if (!passo) return;
    const proximo = botoes[(i + passo + botoes.length) % botoes.length];
    mostrarAba(proximo.dataset.aba);
    proximo.focus();
  });
});

// ---- eventos ----

$('#rodar').addEventListener('click', rodar);
editor.addEventListener('keydown', (evento) => {
  if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey) && !rodando) {
    evento.preventDefault();
    rodar();
  }
});

$('#csv').addEventListener('click', async () => {
  const url = URL.createObjectURL(new Blob([await motor.exportar()], { type: 'text/csv' }));
  el('a', { href: url, download: 'resultado.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#arquivos').addEventListener('change', async (evento) => {
  await abrirArquivos([...evento.target.files]);
  evento.target.value = '';
});
document.addEventListener('dragover', (evento) => evento.preventDefault());
document.addEventListener('drop', (evento) => {
  evento.preventDefault();
  abrirArquivos([...evento.dataTransfer.files]);
});

$('#exemplos').append(...EXEMPLOS.map(([nome, sql]) => el('li', {},
  el('button', { type: 'button', className: 'texto', onclick: () => { editor.value = sql; if (!rodando) rodar(); } }, nome))));

// ---- início ----

editor.value = EXEMPLOS[0][1];
try {
  for (const nome of ['vendas', 'consultores', 'metas']) {
    const res = await fetch(`dados/${nome}.csv`);
    if (!res.ok) throw new Error('Não foi possível carregar as tabelas de exemplo.');
    await adicionarTabela(`${nome}.csv`, await res.text());
  }
  await rodar();
} catch (erro) {
  mostrarErro(erro);
}
$('#rodar').disabled = false;
