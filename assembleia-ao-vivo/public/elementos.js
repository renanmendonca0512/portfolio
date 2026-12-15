// Texto entra sempre como texto, nunca como HTML: o nome de uma assembleia não
// consegue virar código na página de ninguém.
export function el(tag, props = {}, ...filhos) {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}

export const botao = (texto, onclick, className = '') => el('button', { type: 'button', onclick, className }, texto);
export const porcento = (n) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
