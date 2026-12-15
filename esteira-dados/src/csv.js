import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

// Nenhum registro de verdade chega perto disto. Sem o limite, umas aspas esquecidas no
// começo do arquivo fariam o resto dele caber num campo só, e na memória.
const MAIOR_REGISTRO = 100_000;

// Lê o arquivo uma vez, sem guardá-lo: calcula o hash e descobre a codificação. O Excel
// em português costuma salvar em Windows-1252, e não em UTF-8.
export async function examinar(caminho) {
  const hash = createHash('sha256');
  const decodificador = new TextDecoder('utf-8', { fatal: true });
  let codificacao = 'utf-8';
  const conferir = (parte, opcoes) => {
    if (codificacao !== 'utf-8') return;
    try {
      decodificador.decode(parte, opcoes);
    } catch {
      codificacao = 'windows-1252';
    }
  };
  for await (const parte of createReadStream(caminho)) {
    hash.update(parte);
    conferir(parte, { stream: true });
  }
  conferir(); // acusa uma letra acentuada cortada no fim do arquivo
  return { hash: hash.digest('hex'), codificacao };
}

// Entrega { linha, campos } um por um. `linha` é a posição no arquivo onde o registro
// começa, para a pessoa achar o problema no editor.
export async function* lerRegistros(caminho, codificacao) {
  yield* separar(emTexto(createReadStream(caminho), codificacao));
}

async function* emTexto(partes, codificacao) {
  const decodificador = new TextDecoder(codificacao);
  for await (const parte of partes) yield decodificador.decode(parte, { stream: true });
  yield decodificador.decode();
}

export async function* separar(textos) {
  let separador = null;
  let campos = [], campo = '', tamanho = 0;
  let aspas = false, fechou = false, retorno = false;
  let linha = 1, inicio = 1;

  const encerrar = () => {
    const registro = { linha: inicio, campos: [...campos, campo] };
    campos = [];
    campo = '';
    tamanho = 0;
    fechou = false;
    inicio = linha;
    return registro.campos.length === 1 && registro.campos[0] === '' ? null : registro;
  };

  for await (const texto of aCabecalho(textos)) {
    separador ??= descobrirSeparador(texto);
    for (const c of texto) {
      // \r\n é uma quebra só, mesmo quando os dois caem em pedaços diferentes do arquivo.
      if (retorno && c === '\n') {
        retorno = false;
        if (aspas) campo += c;
        continue;
      }
      retorno = c === '\r';
      const quebra = c === '\n' || c === '\r';
      if (quebra) linha++;
      if (++tamanho > MAIOR_REGISTRO) {
        throw new Error(`O registro da linha ${inicio} é grande demais. Confira se há aspas sem fechar.`);
      }

      if (aspas) {
        if (c === '"') [aspas, fechou] = [false, true];
        else campo += c;
      } else if (c === '"' && fechou) {
        campo += c; // aspas dobradas dentro do campo valem uma
        [aspas, fechou] = [true, false];
      } else if (c === '"' && campo === '') {
        aspas = true;
      } else if (c === separador) {
        campos.push(campo);
        campo = '';
        fechou = false;
      } else if (quebra) {
        const registro = encerrar();
        if (registro) yield registro;
      } else {
        campo += c;
        fechou = false;
      }
    }
  }
  if (aspas) throw new Error(`O registro da linha ${inicio} abre aspas e não fecha.`);
  const ultimo = encerrar();
  if (ultimo) yield ultimo;
}

// Junta os pedaços até ter o cabeçalho inteiro, de onde sai o separador.
async function* aCabecalho(textos) {
  let comeco = '';
  for await (const texto of textos) {
    if (comeco === null) {
      yield texto;
      continue;
    }
    comeco += texto;
    if (/[\r\n]/.test(comeco) || comeco.length > MAIOR_REGISTRO) {
      yield comeco.replace(/^﻿/, '');
      comeco = null;
    }
  }
  if (comeco) yield comeco.replace(/^﻿/, '');
}

function descobrirSeparador(texto) {
  const cabecalho = texto.split(/[\r\n]/, 1)[0];
  const contar = (s) => cabecalho.split(s).length;
  return [';', ',', '\t'].reduce((a, b) => (contar(b) > contar(a) ? b : a));
}

export function paraCsv(linhas) {
  return `﻿${linhas.map((linha) => linha.map(celula).join(';')).join('\r\n')}\r\n`;
}

function celula(valor) {
  let texto = String(valor ?? '');
  // Texto começando com = + - @ vira fórmula no Excel. O apóstrofo impede.
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[";\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}
