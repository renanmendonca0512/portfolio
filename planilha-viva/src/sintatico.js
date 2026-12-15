import { ErroDeFormula, separar } from './lexico.js';
import { celulasDe, lerReferencia } from './referencias.js';

// Monta a árvore por descida recursiva. Cada função cuida de uma precedência e chama a
// que prende mais forte. Da mais fraca para a mais forte, como no Excel:
//   = <> < <= > >=    &    + -    * /    ^    sinal    %
const MAIOR_FORMULA = 2_000;
const MAIS_FUNDO = 60;

export function montar(formula) {
  if (formula.length > MAIOR_FORMULA) throw new ErroDeFormula(`A fórmula passa de ${MAIOR_FORMULA} letras.`, MAIOR_FORMULA);
  const tokens = separar(formula);
  const usadas = new Set();
  let atual = 0, fundo = 0;

  const ver = () => tokens[atual];
  const ehSimbolo = (...textos) => ver().tipo === 'simbolo' && textos.includes(ver().texto);
  const avancar = () => tokens[atual++];
  const falhar = (mensagem) => {
    const t = ver();
    throw new ErroDeFormula(mensagem ?? (t.tipo === 'fim' ? 'A fórmula está incompleta.' : `"${t.texto}" está fora do lugar.`), t.posicao);
  };
  const exigir = (texto) => (ehSimbolo(texto) ? avancar() : falhar(ver().tipo === 'fim' ? `Falta "${texto}".` : undefined));

  const daEsquerda = (operadores, mais_forte) => () => {
    let no = mais_forte();
    while (ehSimbolo(...operadores)) no = { tipo: 'conta', operador: avancar().texto, a: no, b: mais_forte() };
    return no;
  };
  const potencia = daEsquerda(['^'], sinal);
  const produto = daEsquerda(['*', '/'], potencia);
  const soma = daEsquerda(['+', '-'], produto);
  const juncao = daEsquerda(['&'], soma);
  const expressao = daEsquerda(['=', '<>', '<', '<=', '>', '>='], juncao);

  // Milhares de parênteses abertos estourariam a pilha do navegador.
  function descer(fazer) {
    if (++fundo > MAIS_FUNDO) falhar('Há parênteses demais, um dentro do outro.');
    const no = fazer();
    fundo--;
    return no;
  }

  function sinal() {
    if (!ehSimbolo('-', '+')) return porcentagem();
    const operador = avancar().texto;
    const a = descer(sinal);
    return operador === '-' ? { tipo: 'negativo', a } : a;
  }

  function porcentagem() {
    let no = primario();
    while (ehSimbolo('%')) {
      avancar();
      no = { tipo: 'conta', operador: '/', a: no, b: { tipo: 'valor', valor: 100 } };
    }
    return no;
  }

  function primario() {
    const t = ver();
    if (t.tipo === 'numero') return { tipo: 'valor', valor: Number(avancar().texto.replace(',', '.')) };
    if (t.tipo === 'texto') return { tipo: 'valor', valor: avancar().texto.slice(1, -1).replaceAll('""', '"') };
    if (t.tipo === 'erro') return { tipo: 'erro', codigo: avancar().texto };
    if (t.tipo === 'referencia') return referencia();
    if (t.tipo === 'nome') return nomeOuFuncao();
    if (!ehSimbolo('(')) falhar();
    avancar();
    const no = descer(expressao);
    exigir(')');
    return no;
  }

  function referencia() {
    const inicio = lerReferencia(avancar().texto);
    const intervalo = ehSimbolo(':');
    let fim = inicio;
    if (intervalo) {
      avancar();
      if (ver().tipo !== 'referencia') falhar('Depois de ":" vem a última célula do intervalo.');
      fim = lerReferencia(avancar().texto);
    }
    if (!inicio.existe || !fim.existe) return { tipo: 'erro', codigo: '#REF!' };
    const linhas = celulasDe(inicio, fim);
    for (const celula of linhas.flat()) usadas.add(celula);
    return intervalo ? { tipo: 'intervalo', linhas } : { tipo: 'celula', nome: linhas[0][0] };
  }

  function nomeOuFuncao() {
    const texto = avancar().texto.toUpperCase();
    if (!ehSimbolo('(')) {
      if (texto === 'VERDADEIRO' || texto === 'FALSO') return { tipo: 'valor', valor: texto === 'VERDADEIRO' };
      return { tipo: 'erro', codigo: '#NOME?' };
    }
    avancar();
    const argumentos = [];
    if (!ehSimbolo(')')) {
      do argumentos.push(descer(expressao)); while (ehSimbolo(';') && avancar());
    }
    exigir(')');
    return { tipo: 'funcao', nome: texto, argumentos };
  }

  const arvore = expressao();
  if (ver().tipo !== 'fim') falhar();
  return { arvore, usadas };
}
