// Leitura que preserva o arquivo: nada é convertido nem aparado. Conferir é trabalho das regras.
export function lerArquivo(bytes) {
  const { texto, codificacao } = decodificar(bytes);
  const separador = descobrirSeparador(texto);
  const registros = separarCampos(texto, separador);
  if (!registros.length) throw new Error('O arquivo está vazio.');
  const [cabecalho, ...linhas] = registros;
  if (cabecalho.length < 2) throw new Error('Só achei uma coluna. O arquivo precisa ser CSV, separado por ponto e vírgula, vírgula ou tabulação.');
  if (!linhas.length) throw new Error('O arquivo só tem o cabeçalho.');
  return { cabecalho, linhas, separador, codificacao };
}

// O Excel em português ainda salva CSV em Windows-1252 quando não se escolhe "CSV UTF-8".
function decodificar(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('Este é um arquivo do Excel (.xlsx). Salve como CSV e abra de novo.');
  if (bytes.includes(0)) throw new Error('Este arquivo não é um CSV em texto simples.');
  try {
    return { texto: new TextDecoder('utf-8', { fatal: true }).decode(bytes), codificacao: 'UTF-8' };
  } catch {
    return { texto: new TextDecoder('windows-1252').decode(bytes), codificacao: 'Windows-1252' };
  }
}

function descobrirSeparador(texto) {
  const primeira = texto.slice(0, texto.search(/[\r\n]|$/)).replace(/"[^"]*"/g, '');
  const contar = (s) => primeira.split(s).length;
  return [';', ',', '\t'].reduce((a, b) => (contar(b) > contar(a) ? b : a));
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

// Com BOM, o Excel reconhece os acentos.
export function paraCsv(cabecalho, linhas, separador = ';') {
  const celula = (texto) => (texto.includes(separador) || /["\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto);
  return `﻿${[cabecalho, ...linhas].map((linha) => linha.map(celula).join(separador)).join('\r\n')}\r\n`;
}
