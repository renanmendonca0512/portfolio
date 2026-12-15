// Regressão logística pelo método de Newton. Não há passo de aprendizado para ajustar,
// converge em poucas voltas e, de quebra, dá o erro padrão de cada peso.

const sigmoide = (z) => 1 / (1 + Math.exp(-z));
const produto = (a, b) => a.reduce((soma, v, i) => soma + v * b[i], 0);

// linhas: [[x1, x2...]]   alvos: [0, 1, 0...]
export function treinar(linhas, alvos, { maximoDeVoltas = 25 } = {}) {
  if (linhas.length !== alvos.length) throw new Error('Cada linha precisa de um alvo.');
  const { medias, desvios } = medir(linhas);
  // Com todas as colunas na mesma escala, a conta fica estável. O 1 é o intercepto.
  const matriz = linhas.map((linha) => [1, ...linha.map((v, j) => (v - medias[j]) / desvios[j])]);
  let pesos = Array(matriz[0].length).fill(0);

  for (let volta = 1; volta <= maximoDeVoltas; volta++) {
    const { gradiente, curvatura } = derivar(matriz, alvos, pesos);
    const passo = resolver(curvatura, gradiente);
    pesos = pesos.map((p, i) => p + passo[i]);
    // Um peso de 15 desvios quer dizer que alguma coluna separa os grupos sem erro. O
    // ótimo seria infinito, e o resultado, sem sentido.
    if (pesos.some((p) => !(Math.abs(p) < 15))) break;
    if (Math.max(...passo.map(Math.abs)) < 1e-9) {
      return naEscalaOriginal(pesos, inverter(derivar(matriz, alvos, pesos).curvatura), medias, desvios, volta);
    }
  }
  throw new Error('O treino não convergiu. Alguma variável separa os grupos perfeitamente.');
}

export const prever = ({ intercepto, pesos }, linha) => sigmoide(intercepto + produto(pesos, linha));

// Quanto cada variável afasta esta cota de uma cota média, em logito. A soma das
// partes com a base devolve exatamente a previsão.
export function explicar({ intercepto, pesos, medias }, linha) {
  return {
    base: intercepto + produto(pesos, medias),
    partes: pesos.map((p, j) => p * (linha[j] - medias[j])),
  };
}

function medir(linhas) {
  const colunas = linhas[0].map((_, j) => linhas.map((l) => l[j]));
  const medias = colunas.map((c) => c.reduce((a, b) => a + b, 0) / c.length);
  const desvios = colunas.map((c, j) => Math.sqrt(c.reduce((s, v) => s + (v - medias[j]) ** 2, 0) / c.length));
  const parada = desvios.findIndex((d) => d < 1e-12);
  if (parada !== -1) throw new Error(`A coluna ${parada + 1} tem sempre o mesmo valor e não ensina nada.`);
  return { medias, desvios };
}

function derivar(matriz, alvos, pesos) {
  const n = pesos.length;
  const gradiente = Array(n).fill(0);
  const curvatura = Array.from({ length: n }, () => Array(n).fill(0));
  matriz.forEach((linha, i) => {
    const p = sigmoide(produto(linha, pesos));
    const peso = p * (1 - p);
    for (let a = 0; a < n; a++) {
      gradiente[a] += (alvos[i] - p) * linha[a];
      for (let b = a; b < n; b++) curvatura[a][b] += peso * linha[a] * linha[b];
    }
  });
  for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) curvatura[a][b] = curvatura[b][a];
  return { gradiente, curvatura };
}

// Eliminação de Gauss com troca de linhas.
function resolver(matriz, lado) {
  const n = lado.length;
  const m = matriz.map((linha, i) => [...linha, lado[i]]);
  for (let c = 0; c < n; c++) {
    let pivo = c;
    for (let l = c + 1; l < n; l++) if (Math.abs(m[l][c]) > Math.abs(m[pivo][c])) pivo = l;
    if (Math.abs(m[pivo][c]) < 1e-9) throw new Error('Há variáveis repetidas: uma é combinação das outras.');
    [m[c], m[pivo]] = [m[pivo], m[c]];
    for (let l = c + 1; l < n; l++) {
      const fator = m[l][c] / m[c][c];
      for (let k = c; k <= n; k++) m[l][k] -= fator * m[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let l = n - 1; l >= 0; l--) {
    x[l] = (m[l][n] - produto(m[l].slice(l + 1, n), x.slice(l + 1))) / m[l][l];
  }
  return x;
}

const inverter = (matriz) => {
  const colunas = matriz.map((_, j) => resolver(matriz, matriz.map((__, i) => (i === j ? 1 : 0))));
  return matriz.map((_, i) => colunas.map((c) => c[i]));
};

// Devolve os pesos para as unidades de origem: dias, parcelas, pontos de renda.
function naEscalaOriginal(pesos, covariancia, medias, desvios, voltas) {
  const [base, ...padronizados] = pesos;
  const originais = padronizados.map((p, j) => p / desvios[j]);
  return {
    intercepto: base - produto(originais, medias),
    pesos: originais,
    erros: desvios.map((d, j) => Math.sqrt(covariancia[j + 1][j + 1]) / d),
    medias,
    voltas,
  };
}
