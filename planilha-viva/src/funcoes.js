import {
  DIV, ND, NUM, REF, VALOR, arrumar, comparar, conferirNumero, ehErro, emLogico, emNumero, emTexto, lerNumero,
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

// "An*" e "?na": * vale qualquer trecho, ? vale uma letra, e ~ na frente tira esse poder.
function lerPadrao(texto) {
  const pecas = [];
  for (let i = 0; i < texto.length; i++) {
    if (texto[i] === '~' && '*?~'.includes(texto[i + 1] ?? ' ')) pecas.push({ letra: texto[++i] });
    else if (texto[i] === '*') pecas.push({ trecho: true });
    else if (texto[i] === '?') pecas.push({ qualquer: true });
    else pecas.push({ letra: texto[i] });
  }
  return pecas;
}

// Anda pelo texto uma vez e, quando erra, volta só até o último *. Uma expressão regular com
// vários * poderia travar a página com um texto feito para isso.
function combina(texto, pecas) {
  let t = 0, p = 0, estrela = -1, retomar = 0;
  while (t < texto.length) {
    if (pecas[p]?.trecho) [estrela, retomar] = [p++, t];
    else if (pecas[p] && (pecas[p].qualquer || pecas[p].letra === texto[t])) [t, p] = [t + 1, p + 1];
    else if (estrela >= 0) [p, t] = [estrela + 1, ++retomar];
    else return false;
  }
  return pecas.slice(p).every((peca) => peca.trecho);
}

const temCuringa = (v) => typeof v === 'string' && /[*?~]/.test(v);
function testarPadrao(padrao) {
  const pecas = lerPadrao(padrao.toLowerCase());
  return (v) => typeof v === 'string' && combina(v.toLowerCase(), pecas);
}

// Critério de CONT.SE e SOMASE: 10, "Ana", "An*" ou ">=10".
function lerCriterio(criterio) {
  if (typeof criterio !== 'string') return (v) => v !== null && comparar(v, criterio) === 0;
  const [, operador, resto] = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(criterio);
  const alvo = lerNumero(resto) ?? resto;
  if (temCuringa(alvo) && ['=', '<>', undefined].includes(operador)) {
    const atende = testarPadrao(alvo);
    return (v) => !ehErro(v) && atende(v) !== (operador === '<>');
  }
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

// CONT.SES, SOMASES: vários pares de intervalo e critério, e a linha precisa atender a todos.
// Devolve a posição das que atendem, ou um erro.
function atendemTodos(pares, { um, lista }) {
  if (pares.length % 2) return VALOR;
  let posicoes = null, tamanho = null;
  for (let i = 0; i < pares.length; i += 2) {
    const criterio = um(pares[i + 1]);
    if (ehErro(criterio)) return criterio;
    const valores = lista(pares[i]).linhas.flat();
    if (tamanho !== null && valores.length !== tamanho) return VALOR;
    tamanho = valores.length;
    const atende = lerCriterio(criterio);
    posicoes = (posicoes ?? valores.map((_, p) => p)).filter((p) => atende(valores[p]));
  }
  return { posicoes, tamanho };
}

function somaSes([soma, ...pares], contexto) {
  const achadas = atendemTodos(pares, contexto);
  if (ehErro(achadas)) return achadas;
  const somados = contexto.lista(soma).linhas.flat();
  if (somados.length !== achadas.tamanho) return VALOR;
  const escolhidos = achadas.posicoes.map((p) => somados[p]);
  return escolhidos.find(ehErro) ?? somar(escolhidos.filter((v) => typeof v === 'number'));
}

// Posição do valor numa linha ou coluna. Como em PROCV, só a busca exata.
function corresp([procurado, onde, tipo], { um, lista }) {
  const alvo = um(procurado);
  if (ehErro(alvo)) return alvo;
  if (tipo && emNumero(um(tipo)) !== 0) return VALOR;
  const { linhas } = lista(onde);
  if (linhas.length > 1 && linhas[0].length > 1) return ND;
  const posicao = linhas.flat().findIndex(igualA(alvo));
  return posicao === -1 ? ND : posicao + 1;
}

function indice([tabela, linha, coluna], { um, lista }) {
  const { linhas } = lista(tabela);
  let l = emNumero(um(linha)), c = coluna ? emNumero(um(coluna)) : 1;
  if (ehErro(l)) return l;
  if (ehErro(c)) return c;
  // Numa linha só, o único número diz a coluna.
  if (!coluna && linhas.length === 1) [l, c] = [1, l];
  if (!Number.isInteger(l) || !Number.isInteger(c) || l < 1 || c < 1) return VALOR;
  return linhas[l - 1]?.[c - 1] === undefined ? REF : linhas[l - 1][c - 1];
}

const igualA = (alvo) => (temCuringa(alvo) ? testarPadrao(alvo) : (v) => v !== null && !ehErro(v) && comparar(v, alvo) === 0);

// ESQUERDA, DIREITA e EXT.TEXTO. O primeiro argumento é texto, e os outros, quantidades.
const recortar = (cortar) => (argumentos, { um }) => {
  const [texto, ...resto] = argumentos.map(um);
  if (ehErro(texto)) return texto;
  const quantos = resto.map(emNumero);
  const erro = quantos.find(ehErro);
  if (erro) return erro;
  return quantos.some((n) => n < 0) ? VALOR : cortar(emTexto(texto), ...quantos.map(Math.floor));
};

// Só a busca exata. A aproximada, padrão do Excel, erra em silêncio se a tabela não estiver
// em ordem, e é uma das causas mais comuns de planilha errada.
function procv([procurado, tabela, coluna, aproximada], { um, lista }) {
  const alvo = um(procurado);
  const n = emNumero(um(coluna));
  if (ehErro(alvo)) return alvo;
  if (ehErro(n)) return n;
  if (aproximada && emLogico(um(aproximada)) !== false) return VALOR;
  const { linhas } = lista(tabela);
  const bate = igualA(alvo);
  if (!Number.isInteger(n) || n < 1 || n > linhas[0].length) return VALOR;
  const linha = linhas.find(([chave]) => bate(chave));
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
  'CONT.SES': [2, 254, (args, contexto) => {
    const achadas = atendemTodos(args, contexto);
    return ehErro(achadas) ? achadas : achadas.posicoes.length;
  }],
  SOMASES: [3, 255, somaSes],
  PROCV: [3, 4, procv],
  CORRESP: [2, 3, corresp],
  ÍNDICE: [2, 3, indice],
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
  ESQUERDA: [1, 2, recortar((t, n = 1) => t.slice(0, n))],
  DIREITA: [1, 2, recortar((t, n = 1) => (n ? t.slice(-n) : ''))],
  'EXT.TEXTO': [3, 3, recortar((t, inicio, n) => (inicio < 1 ? VALOR : t.slice(inicio - 1, inicio - 1 + n)))],
  ARRUMAR: [1, 1, simples(passar, (v) => emTexto(v).replace(/ +/g, ' ').replace(/^ | $/g, ''))],
  MAIÚSCULA: [1, 1, simples(passar, (v) => emTexto(v).toUpperCase())],
  MINÚSCULA: [1, 1, simples(passar, (v) => emTexto(v).toLowerCase())],
};

// MEDIA e MÉDIA são a mesma função.
const semAcento = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '');
const FUNCOES = new Map(Object.entries(TABELA).map(([nome, dados]) => [semAcento(nome), dados]));
export const acharFuncao = (nome) => FUNCOES.get(semAcento(nome)) ?? null;
export const NOMES = Object.keys(TABELA);
