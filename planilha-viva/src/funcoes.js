import {
  DIV, ND, NUM, VALOR, arrumar, comparar, conferirNumero, ehErro, emLogico, emNumero, emTexto, lerNumero,
} from './valores.js';

// Cada argumento chega como função: calcular é decisão de quem recebe. É o que permite ao
// SE ignorar o lado que não vale e ao SEERRO apanhar o erro.
//
// um(arg) dá um valor só. lista(arg) dá as linhas de um intervalo, ou [[valor]].

// Numa lista, texto e célula vazia são ignorados. Escritos direto na fórmula, contam.
function numeros(argumentos, { lista }) {
  const achados = [];
  for (const arg of argumentos) {
    const { linhas, intervalo } = lista(arg);
    for (const v of linhas.flat()) {
      if (ehErro(v)) return v;
      if (typeof v === 'number') achados.push(v);
      else if (!intervalo && v !== null) {
        const n = emNumero(v);
        if (ehErro(n)) return n;
        achados.push(n);
      }
    }
  }
  return achados;
}

const agregar = (fazer) => (argumentos, contexto) => {
  const lista = numeros(argumentos, contexto);
  return ehErro(lista) ? lista : fazer(lista);
};
const somar = (lista) => conferirNumero(lista.reduce((a, b) => a + b, 0));

// Para funções de argumentos simples: calcula todos e para no primeiro erro.
const simples = (converter, fazer) => (argumentos, { um }) => {
  const valores = [];
  for (const arg of argumentos) {
    const v = converter(um(arg));
    if (ehErro(v)) return v;
    valores.push(v);
  }
  return fazer(...valores);
};
const passar = (v) => v;

const logica = (parar) => (argumentos, { lista }) => {
  let resposta = !parar;
  for (const arg of argumentos) {
    for (const v of lista(arg).linhas.flat()) {
      if (v === null) continue;
      const logico = emLogico(v);
      if (ehErro(logico)) return logico;
      if (logico === parar) resposta = parar;
    }
  }
  return resposta;
};

// Critério de CONT.SE e SOMASE: 10, "Ana" ou ">=10".
function lerCriterio(criterio) {
  if (typeof criterio !== 'string') return (v) => v !== null && comparar(v, criterio) === 0;
  const [, operador, resto] = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(criterio);
  const alvo = lerNumero(resto) ?? resto;
  const testes = {
    '<': (c) => c < 0, '<=': (c) => c <= 0, '>': (c) => c > 0, '>=': (c) => c >= 0, '<>': (c) => c !== 0, '=': (c) => c === 0,
  };
  const testar = testes[operador ?? '='];
  return (v) => {
    if (ehErro(v)) return false;
    // Um valor de outro tipo nunca atende, a não ser que a pergunta seja "diferente de".
    if (typeof (v ?? '') !== typeof alvo) return operador === '<>';
    return testar(comparar(v ?? '', alvo));
  };
}

function somaSe([intervalo, criterio, soma], { um, lista }) {
  const valorDoCriterio = um(criterio);
  if (ehErro(valorDoCriterio)) return valorDoCriterio;
  const atende = lerCriterio(valorDoCriterio);
  const testados = lista(intervalo).linhas.flat();
  const somados = soma ? lista(soma).linhas.flat() : testados;
  if (somados.length !== testados.length) return VALOR;
  const escolhidos = somados.filter((_, i) => atende(testados[i]));
  return escolhidos.find(ehErro) ?? somar(escolhidos.filter((v) => typeof v === 'number'));
}

// Só a busca exata. A aproximada, padrão do Excel, erra em silêncio se a tabela não estiver
// em ordem, e é uma das causas mais comuns de planilha errada.
function procv([procurado, tabela, coluna, aproximada], { um, lista }) {
  const alvo = um(procurado);
  const n = emNumero(um(coluna));
  if (ehErro(alvo)) return alvo;
  if (ehErro(n)) return n;
  if (aproximada && emLogico(um(aproximada)) !== false) return VALOR;
  const { linhas } = lista(tabela);
  if (!Number.isInteger(n) || n < 1 || n > linhas[0].length) return VALOR;
  const linha = linhas.find(([chave]) => chave !== null && !ehErro(chave) && comparar(chave, alvo) === 0);
  return linha ? linha[n - 1] : ND;
}

function arredondar(n, casas = 0) {
  if (!Number.isInteger(casas) || Math.abs(casas) > 15) return NUM;
  // Pelo texto, 1,005 vira 1,01. Multiplicando por 100 daria 1, por causa do ponto flutuante.
  const [base, expoente = 0] = String(arrumar(Math.abs(n))).split('e');
  const inteiro = Math.round(Number(`${base}e${Number(expoente) + casas}`));
  return conferirNumero(Math.sign(n) * Number(`${inteiro}e${-casas}`));
}

// Parcela fixa de um financiamento (tabela Price). Negativa, como no Excel: é dinheiro que sai.
function pgto(taxa, parcelas, valor, futuro = 0) {
  if (parcelas <= 0) return NUM;
  if (taxa === 0) return -(valor + futuro) / parcelas;
  const fator = (1 + taxa) ** parcelas;
  return conferirNumero((-taxa * (valor * fator + futuro)) / (fator - 1));
}

// [mínimo de argumentos, máximo, função]
const TABELA = {
  SOMA: [1, 255, agregar(somar)],
  MÉDIA: [1, 255, agregar((l) => (l.length ? somar(l) / l.length : DIV))],
  MÍNIMO: [1, 255, agregar((l) => l.reduce((a, b) => Math.min(a, b), l[0] ?? 0))],
  MÁXIMO: [1, 255, agregar((l) => l.reduce((a, b) => Math.max(a, b), l[0] ?? 0))],
  'CONT.NÚM': [1, 255, (args, { lista }) => args.flatMap((a) => lista(a).linhas.flat()).filter((v) => typeof v === 'number').length],
  'CONT.VALORES': [1, 255, (args, { lista }) => args.flatMap((a) => lista(a).linhas.flat()).filter((v) => v !== null).length],
  'CONT.SE': [2, 2, ([intervalo, criterio], { um, lista }) => {
    const c = um(criterio);
    return ehErro(c) ? c : lista(intervalo).linhas.flat().filter(lerCriterio(c)).length;
  }],
  SOMASE: [2, 3, somaSe],
  PROCV: [3, 4, procv],
  SE: [2, 3, ([condicao, sim, nao], { um }) => {
    const c = emLogico(um(condicao));
    if (ehErro(c)) return c;
    return c ? um(sim) : nao ? um(nao) : false;
  }],
  SEERRO: [2, 2, ([valor, reserva], { um }) => {
    const v = um(valor);
    return ehErro(v) ? um(reserva) : v;
  }],
  E: [1, 255, logica(false)],
  OU: [1, 255, logica(true)],
  NÃO: [1, 1, simples(emLogico, (v) => !v)],
  ABS: [1, 1, simples(emNumero, Math.abs)],
  ARRED: [1, 2, simples(emNumero, arredondar)],
  INT: [1, 1, simples(emNumero, Math.floor)],
  MOD: [2, 2, simples(emNumero, (a, b) => (b === 0 ? DIV : a - b * Math.floor(a / b)))],
  RAIZ: [1, 1, simples(emNumero, (n) => (n < 0 ? NUM : Math.sqrt(n)))],
  PGTO: [3, 4, simples(emNumero, pgto)],
  CONCATENAR: [1, 255, simples(passar, (...textos) => textos.map(emTexto).join(''))],
  'NÚM.CARACT': [1, 1, simples(passar, (v) => emTexto(v).length)],
  MAIÚSCULA: [1, 1, simples(passar, (v) => emTexto(v).toUpperCase())],
  MINÚSCULA: [1, 1, simples(passar, (v) => emTexto(v).toLowerCase())],
};

// MEDIA e MÉDIA são a mesma função.
const semAcento = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '');
const FUNCOES = new Map(Object.entries(TABELA).map(([nome, dados]) => [semAcento(nome), dados]));
export const acharFuncao = (nome) => FUNCOES.get(semAcento(nome)) ?? null;
export const NOMES = Object.keys(TABELA);
