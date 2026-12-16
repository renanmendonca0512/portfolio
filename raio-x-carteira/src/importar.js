import { ErroDeEntrada } from './filtros.js';

// Lê o CSV de uma carteira. Roda igual no servidor e no navegador (versão online).
//
// Uma linha por cota. As parcelas são opcionais e só servem para o gráfico de atraso.
// Com qualquer linha errada, nada é importado, e a mensagem diz quais são.

const OBRIGATORIAS = ['contrato', 'consultor', 'unidade', 'segmento', 'credito', 'vendida_em', 'cancelada_em'];
const PARCELAS = [1, 2, 3];
const SEGMENTOS = { imovel: 'imovel', auto: 'auto', automovel: 'auto', servicos: 'servicos', servico: 'servicos' };
const MAXIMO_DE_COTAS = 50_000;
const MAXIMO_DE_AVISOS = 15;

const simplificar = (texto) => texto.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s-]+/g, '_');

export function lerCarteira({ texto, data_base: posicao } = {}) {
  const dataBase = typeof posicao === 'string' ? lerData(posicao) : null;
  if (!dataBase) throw new ErroDeEntrada('Informe a data da posição da carteira.');
  if (typeof texto !== 'string' || !texto.trim()) throw new ErroDeEntrada('O arquivo está vazio.');

  const [titulos, ...linhas] = separar(texto.replace(/^﻿/, ''));
  const colunas = new Map(titulos.map((t, i) => [simplificar(t), i]));
  const faltam = OBRIGATORIAS.filter((c) => !colunas.has(c));
  if (faltam.length) throw new ErroDeEntrada(`Faltam colunas na primeira linha: ${faltam.join(', ')}.`);

  const cotas = [], parcelas = [], avisos = [];
  const vistos = new Set();
  const consultores = new Map();

  linhas.forEach((campos, i) => {
    if (campos.every((c) => !c.trim())) return;
    const ler = (coluna) => (campos[colunas.get(coluna)] ?? '').trim();
    const problemas = [];
    const exigir = (valor, problema) => {
      if (valor === null) problemas.push(problema);
      return valor;
    };
    const nome = (coluna) => exigir(ler(coluna).length > 0 && ler(coluna).length <= 80 ? ler(coluna) : null, `${coluna} vazio ou longo demais`);
    const data = (coluna, obrigatoria) => {
      if (!ler(coluna) && !obrigatoria) return null;
      const lida = exigir(lerData(ler(coluna)), `${coluna} "${ler(coluna)}" não é uma data`);
      if (lida > dataBase) problemas.push(`${coluna} é depois da data da posição`);
      return lida;
    };

    const contrato = nome('contrato');
    if (contrato && vistos.has(contrato)) problemas.push(`o contrato ${contrato} aparece mais de uma vez`);
    vistos.add(contrato);
    const consultor = nome('consultor'), unidade = nome('unidade');
    const segmento = exigir(SEGMENTOS[simplificar(ler('segmento'))] ?? null, `segmento "${ler('segmento')}" não é imóvel, auto nem serviços`);
    const credito = exigir(lerDinheiro(ler('credito')), `crédito "${ler('credito')}" não é um valor`);
    const vendida = data('vendida_em', true), cancelada = data('cancelada_em');
    if (vendida && cancelada && cancelada < vendida) problemas.push('o cancelamento é antes da venda');

    for (const numero of PARCELAS) {
      const vence = data(`vence_${numero}`), paga = data(`paga_${numero}`);
      if (paga && !vence) problemas.push(`paga_${numero} sem vence_${numero}`);
      if (vence) parcelas.push({ contrato, numero, vence_em: vence, pago_em: paga });
    }
    if (problemas.length) avisos.push(`Linha ${i + 2}: ${problemas.join('; ')}.`);
    consultores.set(JSON.stringify([consultor, unidade]), { nome: consultor, unidade });
    cotas.push({ contrato, consultor, unidade, segmento, credito, vendida_em: vendida, cancelada_em: cancelada });
  });

  if (avisos.length) {
    const resto = avisos.length - MAXIMO_DE_AVISOS;
    throw new ErroDeEntrada([
      'Nada foi importado. Corrija e envie de novo.', ...avisos.slice(0, MAXIMO_DE_AVISOS), ...(resto > 0 ? [`E mais ${resto}.`] : []),
    ].join('\n'));
  }
  if (!cotas.length) throw new ErroDeEntrada('O arquivo não tem nenhuma cota.');
  if (cotas.length > MAXIMO_DE_COTAS) throw new ErroDeEntrada(`O arquivo tem ${cotas.length} cotas. O máximo é ${MAXIMO_DE_COTAS}.`);
  return {
    dataBase,
    carteira: {
      unidades: [...new Set(cotas.map((c) => c.unidade))],
      consultores: [...consultores.values()],
      cotas,
      parcelas,
    },
  };
}

// 25/03/2026 ou 2026-03-25. Data que não existe, como 31/04, devolve nulo.
export function lerData(texto) {
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  const partes = br ? [br[3], br[2], br[1]] : /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim())?.slice(1);
  if (!partes) return null;
  const [ano, mes, dia] = partes.map(Number);
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1 || dia > new Date(Date.UTC(ano, mes, 0)).getUTCDate()) return null;
  return partes.map((p) => p.padStart(2, '0')).join('-');
}

// "R$ 150.000,00", "150.000", "150000,5" e "150000.50". O ponto seguido de três números é milhar.
export function lerDinheiro(texto) {
  const limpo = texto.replace(/^R\$\s*/, '');
  let valor = null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpo)) valor = Number(limpo.replaceAll('.', '').replace(',', '.'));
  else if (/^\d+([.,]\d{1,2})?$/.test(limpo)) valor = Number(limpo.replace(',', '.'));
  return valor > 0 && valor < 1e10 ? valor : null;
}

// CSV com ; , ou tabulação, e aspas. O separador é o que mais aparece na primeira linha.
function separar(texto) {
  const primeira = texto.slice(0, texto.search(/\r?\n|$/));
  const [separador] = [';', ',', '\t'].sort((a, b) => primeira.split(b).length - primeira.split(a).length);
  const linhas = [[]];
  let campo = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') campo += texto[++i];
      else aspas = false;
    } else if (c === '"' && !campo) aspas = true;
    else if (c === separador || c === '\n') {
      linhas.at(-1).push(campo.replace(/\r$/, ''));
      campo = '';
      if (c === '\n') linhas.push([]);
    } else campo += c;
  }
  if (aspas) throw new ErroDeEntrada('O arquivo tem aspas abertas que não fecham.');
  linhas.at(-1).push(campo.replace(/\r$/, ''));
  return linhas;
}
