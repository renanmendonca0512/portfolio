import { RESERVADAS } from './lexico.js';

// O Excel em português ainda salva CSV em Windows-1252 quando não se escolhe "CSV UTF-8".
export function decodificar(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('Este é um arquivo do Excel (.xlsx). Salve como CSV e abra de novo.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

// Lê um CSV inteiro: aspas, quebra de linha dentro de campo e separador automático.
export function lerCsv(texto) {
  const conteudo = texto.replace(/^﻿/, '');
  const registros = separarCampos(conteudo, descobrirSeparador(conteudo))
    .filter((campos) => campos.length > 1 || campos[0] !== '');
  if (!registros.length) throw new Error('O arquivo está vazio.');

  const [cabecalho, ...corpo] = registros;
  const nomes = nomesUnicos(cabecalho);
  const torta = corpo.findIndex((campos) => campos.length !== nomes.length);
  if (torta !== -1) {
    throw new Error(`O registro ${torta + 2} tem ${corpo[torta].length} campos, e o cabeçalho tem ${nomes.length}.`);
  }

  const colunas = nomes.map((nome, i) => ({ nome, ...descobrirTipo(corpo, i) }));
  const linhas = corpo.map((campos) =>
    campos.map((campo, i) => (campo.trim() === '' ? null : colunas[i].converter(campo))));
  return { colunas: colunas.map(({ nome, tipo }) => ({ nome, tipo })), linhas };
}

function separarCampos(texto, separador) {
  const registros = [];
  let campos = [], campo = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') campo += texto[i++];
      else aspas = false;
    } else if (c === '"' && campo === '') {
      aspas = true;
    } else if (c === separador) {
      campos.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      registros.push([...campos, campo]);
      campos = [];
      campo = '';
    } else {
      campo += c;
    }
  }
  if (aspas) throw new Error('Há aspas abertas e não fechadas no arquivo.');
  if (campo !== '' || campos.length) registros.push([...campos, campo]);
  return registros;
}

function descobrirSeparador(texto) {
  const primeira = texto.slice(0, texto.search(/[\r\n]|$/)).replace(/"[^"]*"/g, '');
  const contar = (s) => primeira.split(s).length;
  return [';', ',', '\t'].reduce((a, b) => (contar(b) > contar(a) ? b : a));
}

function nomesUnicos(cabecalho) {
  const usados = new Set();
  return cabecalho.map((bruto, i) => {
    const base = bruto.trim() || `coluna_${i + 1}`;
    let nome = base;
    for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `${base}_${n}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

// A coluna só é número se todos os valores forem. Zero à esquerda (CPF, CEP) e
// números com mais de 15 dígitos ficam como texto, para não perder nada.
const COM_PONTO = /^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/;
const COM_VIRGULA = /^-?(0|[1-9]\d{0,14}|[1-9]\d{0,2}(\.\d{3}){1,4})(,\d{1,10})?$/;

function descobrirTipo(linhas, i) {
  const valores = linhas.map((campos) => campos[i].trim()).filter((v) => v !== '');
  const todos = (formato) => valores.length > 0 && valores.every((v) => formato.test(v));
  if (todos(COM_PONTO)) return { tipo: 'número', converter: Number };
  if (todos(COM_VIRGULA)) {
    return { tipo: 'número', converter: (v) => Number(v.replaceAll('.', '').replace(',', '.')) };
  }
  // 25/03/2026 vira 2026-03-25, que ordena e compara na ordem do calendário. Basta uma data
  // impossível, como 31/04, para a coluna ficar como texto: nada é adivinhado.
  if (valores.length && valores.every((v) => emIso(v) !== null)) return { tipo: 'data', converter: (v) => emIso(v.trim()) };
  return { tipo: 'texto', converter: (v) => v };
}

const BRASILEIRA = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{2}:\d{2}(?::\d{2})?))?$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function emIso(texto) {
  const br = BRASILEIRA.exec(texto);
  const partes = br ? [br[3], br[2], br[1]] : ISO.exec(texto)?.slice(1);
  if (!partes) return null;
  const [ano, mes, dia] = partes.map(Number);
  if (mes < 1 || mes > 12 || dia < 1 || dia > new Date(Date.UTC(ano, mes, 0)).getUTCDate()) return null;
  const data = partes.map((p) => p.padStart(2, '0')).join('-');
  return br?.[4] ? `${data} ${br[4]}` : data;
}

// "Vendas 2026.csv" vira vendas_2026, para não precisar de aspas na consulta.
export function nomeDaTabela(arquivo) {
  const nome = arquivo.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  if (!nome) return 'tabela';
  return /^\p{N}/u.test(nome) || RESERVADAS.has(nome) ? `t_${nome}` : nome;
}

// Ponto e vírgula e BOM: é assim que o Excel em português abre sem desmontar.
export function paraCsv(titulos, linhas) {
  return `\uFEFF${[titulos, ...linhas].map((linha) => linha.map(celula).join(';')).join('\r\n')}\r\n`;
}

function celula(valor) {
  if (valor === null) return '';
  if (typeof valor === 'number') return String(valor).replace('.', ',');
  let texto = String(valor);
  // Texto começando com = + - @ vira fórmula no Excel. O apóstrofo impede.
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[";\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}
