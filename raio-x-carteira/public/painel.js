import { el, tabela, vazio } from './elementos.js';
import { SEGMENTOS, data, dinheiro, dinheiroCurto, inteiro, mesAno, porcento } from './formatos.js';
import * as graficos from './graficos.js';

const $ = (seletor) => document.querySelector(seletor);
const filtros = $('#filtros');
let detalhe = null; // safra ou consultor clicado: { campo, valor, nome }
let pedidoAtual = 0;

async function buscar(rota, params) {
  const res = await fetch(`/api/${rota}${params ? `?${params}` : ''}`);
  if (res.status === 401) {
    location.replace('/entrar.html');
    return new Promise(() => {}); // a página já está trocando
  }
  const corpo = await res.json();
  if (!res.ok) throw new Error(corpo.erro);
  return corpo;
}

function parametros(extra = {}) {
  const campos = { ...Object.fromEntries(new FormData(filtros)), ...extra };
  return new URLSearchParams(Object.entries(campos).filter(([, valor]) => valor !== ''));
}

async function iniciar() {
  const eu = await buscar('eu');
  $('#quem').textContent = eu.nome;
  if (!eu.data_base) {
    $('#manchete').textContent = 'A carteira está vazia. Rode "npm run popular".';
    return;
  }
  $('#posicao').textContent = `Posição de ${data(eu.data_base)} · dados fictícios`;

  const opcao = (value, texto) => el('option', { value }, texto);
  filtros.unidade.append(
    ...(eu.perfil === 'diretoria' ? [opcao('', 'Todas')] : []),
    ...eu.unidades.map((u) => opcao(u.id, u.nome)),
  );
  filtros.unidade.disabled = eu.perfil !== 'diretoria';
  filtros.desde.append(opcao('', 'O início'), ...eu.safras.map((s) => opcao(s, mesAno(s))));
  await atualizar();
}

async function atualizar() {
  const pedido = ++pedidoAtual;
  $('#painel').ariaBusy = 'true';
  $('#erro').textContent = '';
  try {
    const params = parametros();
    const [[resumo], curva, safras, consultores, atrasos] = await Promise.all(
      ['resumo', 'curva', 'safras', 'consultores', 'atrasos'].map((nome) => buscar(`indicadores/${nome}`, params)),
    );
    if (pedido !== pedidoAtual) return; // o filtro mudou enquanto carregava

    $('#manchete').textContent = manchete(curva);
    $('#numeros').replaceChildren(...numeros(resumo));
    $('#curva').replaceChildren(graficos.curva(curva));
    $('#curva-tabela').replaceChildren(graficos.curvaEmTabela(curva));
    $('#atrasos').replaceChildren(graficos.atrasos(atrasos));
    $('#safras').replaceChildren(graficos.safras(safras, (safra) =>
      abrirDetalhe({ campo: 'safra', valor: safra, nome: `safra ${mesAno(safra)}` })));
    $('#consultores').replaceChildren(graficos.consultores(consultores, (c) =>
      abrirDetalhe({ campo: 'consultor', valor: c.consultor_id, nome: c.consultor })));
    await listarContratos();
  } catch (erro) {
    if (pedido === pedidoAtual) avisar(erro);
  } finally {
    if (pedido === pedidoAtual) $('#painel').ariaBusy = 'false';
  }
}

function manchete(curva) {
  const total = curva.reduce((soma, l) => soma + l.cancelamentos, 0);
  if (total < 20) return 'Poucos cancelamentos neste recorte para apontar um padrão.';
  const pico = curva.reduce((a, b) => (b.taxa > a.taxa ? b : a));
  return `O cancelamento é mais forte no ${pico.mes}º mês: ${porcento(pico.taxa)} das cotas que chegam ativas a ele cancelam.`;
}

function numeros(r) {
  const item = (nome, valor, nota) => el('div', {}, el('dt', {}, nome), el('dd', {}, valor, el('small', {}, nota)));
  return [
    item('Cotas vendidas', inteiro(r.vendidas), `${dinheiroCurto(r.credito_vendido)} em crédito`),
    item('Canceladas', inteiro(r.canceladas), `${dinheiroCurto(r.credito_cancelado)} em crédito`),
    item('Permanência em 6 meses', porcento(r.permanencia_6), `entre ${inteiro(r.base_6)} cotas com 6 meses`),
    item('Permanência em 12 meses', porcento(r.permanencia_12), `entre ${inteiro(r.base_12)} cotas com 12 meses`),
  ];
}

async function abrirDetalhe(novo) {
  detalhe = novo;
  try {
    await listarContratos();
    $('#contratos').scrollIntoView({ block: 'start' });
  } catch (erro) {
    avisar(erro);
  }
}

async function listarContratos() {
  const params = parametros(detalhe ? { [detalhe.campo]: detalhe.valor } : {});
  const { total, linhas } = await buscar('cancelamentos', params);
  $('#contratos-titulo').textContent = `Contratos cancelados${detalhe ? `: ${detalhe.nome}` : ''}`;
  $('#contratos-apoio').textContent = total > linhas.length
    ? `Mostrando os ${linhas.length} mais recentes de ${inteiro(total)}. O CSV traz todos.`
    : `${inteiro(total)} no total.`;
  $('#limpar').hidden = !detalhe;
  $('#csv').href = `/api/cancelamentos.csv?${params}`;
  $('#contratos-tabela').replaceChildren(linhas.length ? tabela([
    { titulo: 'Contrato', valor: (l) => l.contrato },
    { titulo: 'Consultor', valor: (l) => l.consultor },
    { titulo: 'Unidade', valor: (l) => l.unidade },
    { titulo: 'Segmento', valor: (l) => SEGMENTOS[l.segmento] },
    { titulo: 'Crédito', num: true, valor: (l) => dinheiro(l.credito) },
    { titulo: 'Venda', num: true, valor: (l) => data(l.vendida_em) },
    { titulo: 'Cancelamento', num: true, valor: (l) => data(l.cancelada_em) },
    { titulo: 'Mês de vida', num: true, valor: (l) => `${l.mes_de_vida}º` },
  ], linhas) : vazio('Nenhum contrato cancelado neste recorte.'));
}

function avisar(erro) {
  $('#erro').textContent = erro.message;
}

filtros.addEventListener('change', () => { detalhe = null; atualizar(); });
$('#limpar').addEventListener('click', () => { detalhe = null; listarContratos().catch(avisar); });
$('#sair').addEventListener('click', async () => {
  await fetch('/api/sair', { method: 'POST' });
  location.replace('/entrar.html');
});
$('#copiar').addEventListener('click', async (evento) => {
  await navigator.clipboard.writeText($('#sql-texto').textContent);
  evento.target.textContent = 'Copiado';
});
for (const botao of document.querySelectorAll('[data-sql]')) {
  botao.addEventListener('click', async () => {
    const res = await fetch(`/api/sql/${botao.dataset.sql}`);
    if (!res.ok) return avisar(new Error('Não foi possível abrir a consulta.'));
    $('#sql-titulo').textContent = botao.closest('section').querySelector('h2').textContent;
    $('#sql-texto').textContent = await res.text();
    $('#copiar').textContent = 'Copiar';
    $('#janela-sql').showModal();
  });
}

iniciar().catch(avisar);
