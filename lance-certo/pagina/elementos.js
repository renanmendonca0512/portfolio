export function el(tag, props = {}, ...filhos) {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}

export function svg(tag, atributos = {}, ...filhos) {
  const no = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos);
  return no;
}

const casas = (n, minimo, maximo = minimo) => n.toLocaleString('pt-BR', { minimumFractionDigits: minimo, maximumFractionDigits: maximo });
export const reais = (n) => `R$ ${casas(Math.round(n), 0)}`;
export const centavos = (n) => `R$ ${casas(n, 2)}`;
export const porcento = (n, quantas = 2) => `${casas(n * 100, 0, quantas)}%`;
export const mil = (n) => (n >= 1e6 ? `${casas(n / 1e6, 0, 2)} mi` : n >= 1e3 ? `${casas(n / 1e3, 0, 1)} mil` : casas(n, 0));
