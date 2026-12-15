import { colar, copiar, lerColado, mover as moverArea } from '../src/area.js';
import { exemplo } from '../src/exemplo.js';
import { NOMES } from '../src/funcoes.js';
import { Planilha } from '../src/planilha.js';
import { COLUNAS, LINHAS, celulasDe, lerReferencia, nome } from '../src/referencias.js';
import { ehErro, mostrar } from '../src/valores.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos);
  return no;
};
const GUARDADO = 'planilha-viva';
const EXPLICACOES = {
  '#DIV/0!': 'Divisão por zero, ou média de nenhum número.',
  '#CICLO!': 'A fórmula depende dela mesma, direta ou indiretamente.',
  '#NOME?': 'Não conheço esse nome. Texto precisa de aspas.',
  '#VALOR!': 'O tipo do valor não serve aqui, ou falta um argumento.',
  '#REF!': `A célula não existe. A planilha vai de A1 a ${nome(COLUNAS - 1, LINHAS - 1)}.`,
  '#N/D': 'O valor procurado não está na tabela.',
  '#NÚM!': 'A conta não tem resultado, ou ele é grande demais.',
};

const planilha = new Planilha();
const quadros = new Map();
const campo = el('input', { id: 'campo', autocomplete: 'off', spellcheck: false });
campo.setAttribute('aria-describedby', 'explicacao');
const formula = $('formula');

let fixa = { coluna: 0, linha: 0 }; // onde a seleção começou: é a célula atual
let ponta = fixa;
let editando = false;
let copia = null;

// ——— desenho

function montarGrade() {
  const cabeca = el('tr', {}, el('th'));
  for (let c = 0; c < COLUNAS; c++) cabeca.append(el('th', { scope: 'col', textContent: nome(c, 0)[0] }));
  const corpo = el('tbody');
  for (let l = 0; l < LINHAS; l++) {
    const tr = el('tr', {}, el('th', { scope: 'row', textContent: l + 1 }));
    for (let c = 0; c < COLUNAS; c++) {
      const td = el('td');
      td.dataset.nome = nome(c, l);
      quadros.set(td.dataset.nome, td);
      tr.append(td);
    }
    corpo.append(tr);
  }
  $('grade').append(el('table', {}, el('thead', {}, cabeca), corpo), campo);
}

function desenharCelula(n) {
  const valor = planilha.valor(n), texto = planilha.texto(n), td = quadros.get(n);
  // "1%" digitado continua aparecendo como 1%, e não 0,01.
  td.textContent = /^[^=].*%$/.test(texto) && typeof valor === 'number' ? texto : mostrar(valor);
  td.classList.toggle('numero', typeof valor === 'number');
  td.classList.toggle('logico', typeof valor === 'boolean');
  td.classList.toggle('erro', ehErro(valor));
}

let pintadas = [];
function pintar(n, classe) {
  quadros.get(n).classList.add(classe);
  pintadas.push([n, classe]);
}

function desenharSelecao({ rolar = true } = {}) {
  for (const [n, classe] of pintadas) quadros.get(n).classList.remove(classe);
  pintadas = [];
  document.querySelectorAll('th.atual').forEach((th) => th.classList.remove('atual'));

  const atual = nome(fixa.coluna, fixa.linha), td = quadros.get(atual);
  const selecionadas = celulasDe(fixa, ponta).flat();
  if (selecionadas.length > 1) for (const n of selecionadas) pintar(n, 'selecionada');
  for (const n of planilha.usadas(atual)) pintar(n, 'usada');
  for (const n of planilha.dependentes(atual)) pintar(n, 'dependente');
  td.parentNode.firstChild.classList.add('atual');
  document.querySelector('thead tr').children[fixa.coluna + 1].classList.add('atual');

  Object.assign(campo.style, {
    left: `${td.offsetLeft - 1}px`, top: `${td.offsetTop - 1}px`, width: `${td.offsetWidth + 1}px`, height: `${td.offsetHeight + 1}px`,
  });
  if (!editando) {
    campo.value = formula.value = planilha.texto(atual);
    // Tudo selecionado: a primeira letra digitada substitui o que havia, em qualquer teclado.
    campo.setSelectionRange(0, campo.value.length);
  }
  campo.setAttribute('aria-label', `${atual}, ${td.textContent || 'vazia'}`);
  $('endereco').textContent = atual;
  explicar(atual);
  if (rolar) mostrarNaTela(quadros.get(nome(ponta.coluna, ponta.linha)));
}

function explicar(n) {
  const valor = planilha.valor(n), problema = planilha.problema(n);
  const texto = problema
    ? `${problema.mensagem} Veja a posição ${problema.posicao + 1} da fórmula.`
    : ehErro(valor) ? EXPLICACOES[valor.codigo] : '';
  $('explicacao').textContent = texto;
  $('explicacao').classList.toggle('problema', texto !== '');
}

// scrollIntoView deixaria a célula atrás dos cabeçalhos fixos.
function mostrarNaTela(td) {
  const grade = $('grade');
  const [largura, altura] = [td.parentNode.firstChild.offsetWidth, td.offsetHeight];
  if (td.offsetLeft - largura < grade.scrollLeft) grade.scrollLeft = td.offsetLeft - largura;
  if (td.offsetTop - altura < grade.scrollTop) grade.scrollTop = td.offsetTop - altura;
  const sobra = td.offsetLeft + td.offsetWidth - grade.scrollLeft - grade.clientWidth;
  if (sobra > 0) grade.scrollLeft += sobra;
  const abaixo = td.offsetTop + td.offsetHeight - grade.scrollTop - grade.clientHeight;
  if (abaixo > 0) grade.scrollTop += abaixo;
}

// ——— mudanças

const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');

function aplicar(recalculadas, { piscar = true } = {}) {
  for (const n of recalculadas) desenharCelula(n);
  const formulas = recalculadas.filter((n) => planilha.texto(n).startsWith('=') && !planilha.problema(n));
  if (piscar && !semMovimento.matches) {
    for (const n of formulas) quadros.get(n).animate([{ background: 'var(--selecao)' }, {}], 900);
  }
  if (recalculadas.length) {
    $('situacao').textContent = `Recalculei ${formulas.length} de ${planilha.quantasFormulas} fórmulas.`;
    guardar();
  }
  $('desfazer').disabled = !planilha.podeDesfazer;
  $('refazer').disabled = !planilha.podeRefazer;
  desenharSelecao({ rolar: false });
}

const limpas = () => Object.fromEntries(Object.keys(planilha.textos()).map((n) => [n, '']));

function guardar() {
  try {
    localStorage.setItem(GUARDADO, JSON.stringify(planilha.textos()));
  } catch { /* navegador sem espaço ou em modo privado: a planilha segue funcionando */ }
}

function lerGuardado() {
  try {
    const dados = Object.entries(JSON.parse(localStorage.getItem(GUARDADO)) ?? {});
    return dados.length && dados.every(([n, texto]) => quadros.has(n) && typeof texto === 'string') ? Object.fromEntries(dados) : null;
  } catch {
    return null;
  }
}

// ——— edição

function comecar() {
  editando = true;
  campo.classList.add('editando');
}

function editarNoFim() {
  comecar();
  campo.focus();
  campo.setSelectionRange(campo.value.length, campo.value.length);
}

function terminar({ salvar = true, coluna = 0, linha = 0 } = {}) {
  const texto = campo.value, atual = nome(fixa.coluna, fixa.linha), estava = editando;
  editando = false;
  campo.classList.remove('editando');
  if (estava && salvar) aplicar(planilha.editar({ [atual]: texto }));
  mover(coluna, linha, false);
  campo.focus({ preventScroll: true });
}

function mover(colunas, linhas, estender) {
  const de = estender ? ponta : fixa;
  ponta = {
    coluna: Math.min(COLUNAS - 1, Math.max(0, de.coluna + colunas)),
    linha: Math.min(LINHAS - 1, Math.max(0, de.linha + linhas)),
  };
  if (!estender) fixa = ponta;
  desenharSelecao();
}

const SETAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], PageUp: [0, -15], PageDown: [0, 15] };

campo.addEventListener('input', () => {
  if (!editando) comecar();
  formula.value = campo.value;
});

campo.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const comando = e.ctrlKey || e.metaKey;
  const sentido = e.shiftKey ? -1 : 1;
  const fazer = (acao) => {
    e.preventDefault();
    acao();
  };
  if (e.key === 'Enter') return fazer(() => terminar({ linha: sentido }));
  if (editando) {
    if (e.key === 'Escape') fazer(() => terminar({ salvar: false }));
    if (e.key === 'Tab') fazer(() => terminar({ coluna: sentido }));
    return;
  }
  // Fora da edição, Tab sai da grade. Prender o foco aqui impediria quem só usa o teclado
  // de chegar aos botões.
  if (SETAS[e.key]) return fazer(() => mover(...SETAS[e.key], e.shiftKey));
  if (e.key === 'Home') return fazer(() => mover(-COLUNAS, comando ? -LINHAS : 0, e.shiftKey));
  if (e.key === 'F2') return fazer(editarNoFim);
  if (e.key === 'Delete' || e.key === 'Backspace') {
    return fazer(() => aplicar(planilha.editar(Object.fromEntries(celulasDe(fixa, ponta).flat().map((n) => [n, ''])))));
  }
  if (comando && e.key.toLowerCase() === 'z') return fazer(e.shiftKey ? refazer : desfazer);
  if (comando && e.key.toLowerCase() === 'y') return fazer(refazer);
  if (comando && e.key.toLowerCase() === 'a') {
    return fazer(() => {
      [fixa, ponta] = [{ coluna: 0, linha: 0 }, { coluna: COLUNAS - 1, linha: LINHAS - 1 }];
      desenharSelecao({ rolar: false });
    });
  }
});

formula.addEventListener('focus', comecar);
formula.addEventListener('input', () => { campo.value = formula.value; });
formula.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== 'Escape') return;
  e.preventDefault();
  terminar({ salvar: e.key === 'Enter', linha: e.key === 'Enter' ? 1 : 0 });
});
// Sair da barra sem Enter também vale, menos se o foco foi para o campo da própria célula.
for (const caixa of [formula, campo]) {
  caixa.addEventListener('blur', (e) => {
    if (!editando || e.relatedTarget === formula || e.relatedTarget === campo || !document.hasFocus()) return;
    const atual = nome(fixa.coluna, fixa.linha);
    editando = false;
    campo.classList.remove('editando');
    aplicar(planilha.editar({ [atual]: campo.value }));
  });
}

// ——— mouse e toque

const celulaDe = (alvo) => {
  const n = alvo.closest?.('td')?.dataset.nome;
  return n ? lerReferencia(n) : null;
};
const ESPERA_REFERENCIA = /^=(.*[=(;:+\-*/^&<>])?\s*$/s;

$('grade').addEventListener('mousedown', (e) => {
  const alvo = celulaDe(e.target);
  if (!alvo || e.button !== 0) return;
  e.preventDefault();
  if (editando && ESPERA_REFERENCIA.test(campo.value)) {
    // No meio de uma fórmula, o clique escreve o endereço em vez de sair da célula.
    const caixa = document.activeElement === formula ? formula : campo;
    campo.value = formula.value = campo.value + nome(alvo.coluna, alvo.linha);
    caixa.focus();
    return;
  }
  if (editando) terminar();
  ponta = alvo;
  if (!e.shiftKey) fixa = alvo;
  desenharSelecao({ rolar: false });
  campo.focus({ preventScroll: true });
});
$('grade').addEventListener('mouseover', (e) => {
  const alvo = celulaDe(e.target);
  if (!alvo || e.buttons !== 1 || editando) return;
  ponta = alvo;
  desenharSelecao({ rolar: false });
});
$('grade').addEventListener('dblclick', (e) => {
  if (celulaDe(e.target) && !editando) editarNoFim();
});

// ——— copiar, recortar e colar

for (const acao of ['copy', 'cut']) {
  campo.addEventListener(acao, (e) => {
    if (editando) return;
    e.preventDefault();
    copia = { ...copiar(planilha, fixa, ponta), recortada: acao === 'cut' };
    e.clipboardData.setData('text/plain', copia.texto);
  });
}
campo.addEventListener('paste', (e) => {
  if (editando) return;
  e.preventDefault();
  const texto = e.clipboardData.getData('text/plain');
  // Se o texto ainda é o que saiu daqui, cola as fórmulas. Alguns sistemas trocam a quebra de linha.
  const iguais = copia && texto.replace(/\r\n/g, '\n') === copia.texto.replace(/\r\n/g, '\n');
  if (!iguais || !copia.recortada) {
    aplicar(planilha.editar(colar(iguais ? copia : lerColado(texto), fixa, ponta)));
    return;
  }
  const destino = { coluna: Math.min(fixa.coluna, ponta.coluna), linha: Math.min(fixa.linha, ponta.linha) };
  const mudancas = moverArea(planilha, copia, destino);
  if (!mudancas) {
    $('explicacao').textContent = 'O que foi recortado não cabe aqui.';
    return;
  }
  copia = null;
  aplicar(planilha.editar(mudancas));
});

// ——— botões

const desfazer = () => aplicar(planilha.desfazer());
const refazer = () => aplicar(planilha.refazer());
$('desfazer').addEventListener('click', desfazer);
$('refazer').addEventListener('click', refazer);
$('exemplo').addEventListener('click', () => aplicar(planilha.editar({ ...limpas(), ...exemplo() })));
$('limpar').addEventListener('click', () => aplicar(planilha.editar(limpas())));
$('funcoes').textContent = `${NOMES.join(', ')}.`;

montarGrade();
planilha.editar(lerGuardado() ?? exemplo());
planilha.esquecerPassos();
aplicar(Object.keys(planilha.textos()), { piscar: false });
fixa = ponta = lerReferencia('D6');
desenharSelecao({ rolar: false });
