import { lerArquivo, paraCsv } from '../src/arquivo.js';
import { REGRAS, TIPOS, aplicar, conferir, descobrirTipos, linhasRemovidas, naPlanilha, relatorio, temCorrecao } from '../src/conferir.js';
import { HOJE_DO_EXEMPLO, gerarExemplo } from '../src/exemplo.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false));
  return no;
};
const TAMANHO_MAXIMO = 20 * 1024 * 1024;
const POR_VEZ = 100;
const contar = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const padrao = Object.fromEntries(REGRAS.map((r) => [r.id, r.corrige && r.aceita]));

let estado = null; // { nome, tabela, tipos, hoje, achados, ambiguas, aceitos }

// ——— abrir

function abrir(nome, bytes, hoje) {
  $('erro').hidden = true;
  try {
    const tabela = lerArquivo(bytes);
    estado = { nome, tabela, hoje, tipos: descobrirTipos(tabela, hoje) };
    $('hoje').value = hoje;
    desenharColunas();
    refazer();
    $('resultado').hidden = false;
  } catch (erro) {
    estado = null;
    $('resultado').hidden = true;
    $('erro').textContent = `${nome}: ${erro.message}`;
    $('erro').hidden = false;
  }
}

async function abrirArquivo(arquivo) {
  if (!arquivo) return;
  if (arquivo.size > TAMANHO_MAXIMO) {
    $('erro').textContent = `${arquivo.name}: o limite é de 20 MB.`;
    $('erro').hidden = false;
    return;
  }
  // Data local, e não UTC: às 22h no Brasil, em UTC já é amanhã.
  const agora = new Date();
  const hoje = new Date(agora - agora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  abrir(arquivo.name, new Uint8Array(await arquivo.arrayBuffer()), hoje);
}

function refazer() {
  const { tabela, tipos, hoje } = estado;
  Object.assign(estado, conferir(tabela, tipos, hoje));
  estado.aceitos = new Set(estado.achados.filter((a) => padrao[a.regra]).map((a) => a.id));
  desenhar();
}

// ——— desenho

function desenhar() {
  const { nome, tabela, achados, ambiguas } = estado;
  $('nome').textContent = nome;
  const separador = { ';': 'ponto e vírgula', ',': 'vírgula', '\t': 'tabulação' }[tabela.separador];
  $('medidas').textContent = `${contar(tabela.linhas.length, 'linha', 'linhas')}, ${contar(tabela.cabecalho.length, 'coluna', 'colunas')}, separado por ${separador}, ${tabela.codificacao}.`;

  const blocos = REGRAS.map((regra) => ({ regra, itens: achados.filter((a) => a.regra === regra.id) })).filter((b) => b.itens.length);
  const prontas = blocos.filter((b) => b.regra.corrige), pendentes = blocos.filter((b) => !b.regra.corrige);
  $('correcoes').replaceChildren(...(prontas.length ? prontas.map((b) => blocoDaRegra(b, ambiguas)) : [el('p', { className: 'apoio', textContent: 'Nada para corrigir.' })]));
  $('revisar').replaceChildren(...(pendentes.length ? pendentes.map((b) => blocoDaRegra(b, ambiguas)) : [el('p', { className: 'apoio', textContent: 'Nada para revisar.' })]));
  resumir();
}

function desenharColunas() {
  const { tabela, tipos } = estado;
  $('colunas').replaceChildren(...tabela.cabecalho.map((titulo, c) => {
    const escolha = el('select', {}, ...Object.entries(TIPOS).map(([valor, textContent]) => el('option', { value: valor, textContent, selected: valor === tipos[c] })));
    escolha.addEventListener('change', () => {
      tipos[c] = escolha.value;
      refazer();
    });
    return el('label', {}, el('span', { textContent: titulo || `Coluna ${c + 1}` }), escolha);
  }));
}

function blocoDaRegra({ regra, itens }, ambiguas) {
  const { aceitos } = estado;
  const lista = el('details', {}, el('summary', { textContent: 'Ver uma a uma' }));
  const titulo = `r-${regra.id}`;
  const caixa = regra.corrige && el('input', { type: 'checkbox', id: titulo });
  const acertarCaixa = () => {
    const quantos = itens.filter((i) => aceitos.has(i.id)).length;
    caixa.checked = quantos === itens.length;
    caixa.indeterminate = quantos > 0 && quantos < itens.length;
  };
  const aoMudar = () => {
    acertarCaixa();
    resumir();
  };
  // As tabelas só são montadas ao abrir: num arquivo grande podem ser milhares de linhas.
  const montar = () => lista.querySelector('.rolagem, p') ?? lista.append(...tabelaDeItens(regra, itens, aoMudar));
  lista.addEventListener('toggle', () => lista.open && montar());
  if (caixa) {
    acertarCaixa();
    caixa.addEventListener('change', () => {
      for (const i of itens) aceitos[caixa.checked ? 'add' : 'delete'](i.id);
      lista.querySelectorAll('.rolagem, p').forEach((no) => no.remove());
      if (lista.open) montar();
      resumir();
    });
  }
  const aviso = regra.id === 'data-trocada' && ambiguas > 0
    && ` Atenção: ${contar(ambiguas, 'data do arquivo pode', 'datas do arquivo podem')} ser lida${ambiguas === 1 ? '' : 's'} dos dois jeitos, como 04/05. Se parte da coluna veio trocada, confira na origem.`;
  return el('div', { className: regra.corrige ? 'regra' : 'regra sem-caixa' },
    caixa,
    el(caixa ? 'label' : 'span', { className: 'titulo', textContent: regra.nome, ...(caixa && { htmlFor: titulo }) }),
    el('span', { className: 'quantos', textContent: itens.length.toLocaleString('pt-BR') }),
    el('div', { className: 'corpo' }, el('p', { className: 'apoio', textContent: regra.explica + (aviso || '') }), lista));
}

function tabelaDeItens(regra, itens, aoMudar) {
  const { tabela, aceitos } = estado;
  const troca = regra.corrige && regra.id !== 'linha-repetida';
  const linhas = itens.slice(0, POR_VEZ).map((item) => {
    const tr = el('tr', { className: regra.corrige && !aceitos.has(item.id) ? 'recusada' : '' });
    const caixa = regra.corrige && el('input', { type: 'checkbox', checked: aceitos.has(item.id) });
    if (caixa) {
      caixa.setAttribute('aria-label', `Aceitar na linha ${naPlanilha(item.linha)}`);
      caixa.addEventListener('change', () => {
        aceitos[caixa.checked ? 'add' : 'delete'](item.id);
        tr.className = caixa.checked ? '' : 'recusada';
        aoMudar();
      });
    }
    tr.append(...[
      caixa && el('td', {}, caixa),
      el('td', { textContent: naPlanilha(item.linha) }),
      el('td', { textContent: item.coluna === null ? 'todas' : tabela.cabecalho[item.coluna] }),
      el('td', { className: 'valor' }, ...comEspacos(item.antes)),
      troca && el('td', { className: 'valor depois', textContent: item.depois }),
      el('td', { className: 'motivo', textContent: item.motivo }),
    ].filter(Boolean));
    return tr;
  });
  const titulos = [regra.corrige && '', 'Linha', 'Coluna', 'Está', troca && 'Fica', 'Motivo'].filter((t) => t !== false);
  return [
    el('div', { className: 'rolagem' }, el('table', {},
      el('thead', {}, el('tr', {}, ...titulos.map((textContent) => el('th', { scope: 'col', textContent })))), el('tbody', {}, ...linhas))),
    itens.length > POR_VEZ && el('p', { className: 'apoio', textContent: `Mostrando ${POR_VEZ} de ${itens.length.toLocaleString('pt-BR')}. O relatório traz todas.` }),
  ].filter(Boolean);
}

// Espaço sobrando não se vê. Aqui ele aparece marcado.
function comEspacos(texto) {
  return texto.split(/(^\s+|\s+$|\s{2,})/).filter(Boolean)
    .map((parte) => (/^\s+$/.test(parte) ? el('span', { className: 'espaco', textContent: parte.replace(/\s/g, ' ') }) : parte));
}

function resumir() {
  const { achados, aceitos } = estado;
  const removidas = linhasRemovidas(achados, aceitos);
  const ficam = achados.filter((a) => !removidas.has(a.linha));
  const corrigidas = ficam.filter((a) => aceitos.has(a.id)).length;
  const revisar = ficam.filter((a) => !temCorrecao(a)).length;
  $('resumo').textContent = [
    contar(corrigidas, 'célula corrigida', 'células corrigidas'),
    removidas.size > 0 && contar(removidas.size, 'linha removida', 'linhas removidas'),
    `${contar(revisar, 'ponto', 'pontos')} para revisar`,
  ].filter(Boolean).join(', ') + '.';
}

// ——— baixar

function baixar(sufixo, texto) {
  const endereco = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  el('a', { href: endereco, download: `${estado.nome.replace(/\.[^.]*$/, '')}-${sufixo}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(endereco), 1_000);
}
$('baixar').addEventListener('click', () => {
  const { tabela, achados, aceitos } = estado;
  baixar('corrigido', paraCsv(tabela.cabecalho, aplicar(tabela.linhas, achados, aceitos), tabela.separador));
});
$('relatorio').addEventListener('click', () => {
  const { cabecalho, linhas } = relatorio(estado.tabela.cabecalho, estado.achados, estado.aceitos);
  baixar('relatorio', paraCsv(cabecalho, linhas));
});

$('arquivo').addEventListener('change', async (e) => {
  await abrirArquivo(e.target.files[0]);
  e.target.value = ''; // permite escolher o mesmo arquivo de novo
});
$('exemplo').addEventListener('click', () => abrir('cadastro-de-exemplo.csv', new TextEncoder().encode(gerarExemplo().csv), HOJE_DO_EXEMPLO));
$('hoje').addEventListener('change', () => {
  if (!$('hoje').value) return;
  estado.hoje = $('hoje').value;
  refazer();
});
for (const tipo of ['dragover', 'drop', 'dragleave']) {
  document.addEventListener(tipo, (e) => {
    e.preventDefault();
    $('abrir').classList.toggle('soltar', tipo === 'dragover');
    if (tipo === 'drop') abrirArquivo(e.dataTransfer.files[0]);
  });
}
