import { deslocar } from './referencias.js';

export class ErroDeFormula extends Error {
  constructor(mensagem, posicao) {
    super(mensagem);
    this.posicao = posicao;
  }
}

// A ordem importa: "A1" tem de ser tentado antes de nome, e "<=" antes de "<".
const PADROES = [
  ['espaco', /\s+/y],
  ['erro', /#(?:REF!|DIV\/0!|NOME\?|VALOR!|NÚM!|N\/D|CICLO!)/y],
  ['numero', /\d+(?:,\d+)?|,\d+/y],
  ['texto', /"(?:[^"]|"")*"/y],
  ['referencia', /\$?[A-Za-z]{1,3}\$?[1-9]\d{0,4}(?![\p{L}\d_.(])/yu],
  ['nome', /[\p{L}_][\p{L}\d_.]*/yu],
  ['simbolo', /<=|>=|<>|[-+*/^&=<>%();:]/y],
];

export function separar(formula) {
  const tokens = [];
  let posicao = 0;
  while (posicao < formula.length) {
    const token = proximo(formula, posicao);
    if (!token) {
      throw new ErroDeFormula(
        formula[posicao] === '"' ? 'O texto abre aspas e não fecha.' : `Não entendi "${formula[posicao]}".`, posicao);
    }
    if (token.tipo !== 'espaco') tokens.push(token);
    posicao += token.texto.length;
  }
  return [...tokens, { tipo: 'fim', texto: '', posicao }];
}

function proximo(formula, posicao) {
  for (const [tipo, padrao] of PADROES) {
    padrao.lastIndex = posicao;
    const achado = padrao.exec(formula);
    if (achado) return { tipo, texto: achado[0], posicao };
  }
  return null;
}

// Copiar: cada referência anda junto com a fórmula, menos onde há $.
export const ajustar = (texto, colunas, linhas) => reescrever(texto, (r) => deslocar(r, colunas, linhas));

// Mover: só muda quem aponta para dentro da área movida, e aí o $ não segura.
// Um intervalo muda se estiver inteiro lá dentro.
export function acompanhar(texto, movidas, colunas, linhas) {
  const dentro = (r) => movidas.has(r.replaceAll('$', '').toUpperCase());
  return reescrever(texto, (r, outra) => (dentro(r) && dentro(outra ?? r) ? deslocar(r, colunas, linhas, true) : r));
}

// Trabalha nos pedaços, e não com busca e troca no texto: "A1" dentro de aspas continua
// sendo só um texto. `trocar` recebe a referência e, num intervalo, a outra ponta.
function reescrever(texto, trocar) {
  if (!texto.startsWith('=')) return texto;
  let tokens;
  try {
    tokens = separar(texto.slice(1));
  } catch {
    return texto; // fórmula quebrada fica como está
  }
  const ponta = (i, lado) => (tokens[i + lado]?.texto === ':' && tokens[i + 2 * lado]?.tipo === 'referencia' ? tokens[i + 2 * lado].texto : undefined);
  let resultado = '=', fim = 0;
  tokens.forEach((t, i) => {
    resultado += texto.slice(1 + fim, 1 + t.posicao);
    resultado += t.tipo === 'referencia' ? trocar(t.texto, ponta(i, 1) ?? ponta(i, -1)) : t.texto;
    fim = t.posicao + t.texto.length;
  });
  return resultado;
}
