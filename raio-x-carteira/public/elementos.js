// Cria um elemento. Texto entra sempre como texto, nunca como HTML: é o que
// impede um nome de consultor malicioso de virar código na página.
export function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  const { estilo, ...resto } = props;
  Object.assign(no, resto);
  if (estilo) Object.assign(no.style, estilo);
  no.append(...filhos);
  return no;
}

export function svg(tag, atributos = {}, ...filhos) {
  const no = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos);
  return no;
}

// colunas: [{ titulo, valor: (linha) => texto ou elemento, num }]
export function tabela(colunas, linhas) {
  const classe = (c) => ({ className: c.num ? 'num' : '' });
  return el('table', {},
    el('thead', {}, el('tr', {}, ...colunas.map((c) => el('th', { scope: 'col', ...classe(c) }, c.titulo)))),
    el('tbody', {}, ...linhas.map((linha) =>
      el('tr', {}, ...colunas.map((c) => el('td', classe(c), c.valor(linha)))))),
  );
}

export const vazio = (texto = 'Nenhuma cota neste recorte.') => el('p', { className: 'apoio' }, texto);
