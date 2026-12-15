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
export const inteiro = (n) => casas(Math.round(n), 0);
export const decimal = (n, quantas = 2) => casas(n, quantas);
export const porcento = (n, quantas = 0) => `${casas(n * 100, quantas)}%`;
export const comSinal = (n, quantas = 2) => `${n < 0 ? '−' : '+'}${casas(Math.abs(n), quantas)}`;
export const data = (iso) => iso.split('-').reverse().join('/');
