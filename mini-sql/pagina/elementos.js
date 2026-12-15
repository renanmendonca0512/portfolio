// Texto entra sempre como texto, nunca como HTML: um CSV malicioso não vira código.
export function el(tag, props = {}, ...filhos) {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos);
  return no;
}
