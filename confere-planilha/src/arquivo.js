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

// Copia trechos inteiros em vez de somar letra por letra: em arquivo grande, a diferença é de segundos.
function separarCampos(texto, separador) {
  const registros = [];
  const fim = separador === '\t' ? /[\t\r\n]/g : separador === ',' ? /[,\r\n]/g : /[;\r\n]/g;
  let campos = [], i = 0;
  while (i < texto.length) {
    let campo = '';
    if (texto[i] === '"') {
      i++;
      for (;;) {
        const aspas = texto.indexOf('"', i);
        if (aspas === -1) throw new Error('Há aspas abertas e não fechadas no arquivo.');
        campo += texto.slice(i, aspas);
        i = aspas + 1;
        if (texto[i] !== '"') break;
        campo += '"';
        i++;
      }
    }
    fim.lastIndex = i;
    const corte = fim.exec(texto)?.index ?? texto.length;
    campo += texto.slice(i, corte);
    campos.push(campo);
    i = corte + 1;
    if (texto[corte] === separador) {
      // Separador no fim do arquivo: ainda há um último campo, vazio.
      if (i < texto.length) continue;
      campos.push('');
    } else if (texto[corte] === '\r' && texto[i] === '\n') i++;
    registros.push(campos);
    campos = [];
  }
  return registros;
}

// Com BOM, o Excel reconhece os acentos.
export function paraCsv(cabecalho, linhas, separador = ';') {
  const celula = (texto) => (texto.includes(separador) || /["\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto);
  return `﻿${[cabecalho, ...linhas].map((linha) => linha.map(celula).join(separador)).join('\r\n')}\r\n`;
}
