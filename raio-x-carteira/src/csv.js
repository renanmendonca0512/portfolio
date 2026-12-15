// Ponto e vírgula e BOM: é assim que o Excel em português abre sem desmontar.
export function paraCsv(linhas, colunas) {
  const corpo = linhas.map((linha) => colunas.map((c) => celula(linha[c])).join(';'));
  return `﻿${[colunas.join(';'), ...corpo].join('\r\n')}\r\n`;
}

function celula(valor) {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') return String(valor).replace('.', ',');
  let texto = String(valor);
  // Texto começando com = + - @ vira fórmula no Excel. O apóstrofo impede.
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[";\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}
