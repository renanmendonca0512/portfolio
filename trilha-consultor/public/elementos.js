// Texto entra sempre como texto, nunca como HTML: o conteúdo de uma aula ou de
// um nome não consegue virar código na página.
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

export const campo = (texto, entrada) => el('label', { className: 'campo' }, el('span', {}, texto), entrada);

// Devolve a função que fecha. Esc também fecha, e o foco volta para onde estava.
export function janela(titulo, ...conteudo) {
  const no = el('dialog', {}, el('h2', {}, titulo), ...conteudo);
  no.onclose = () => no.remove();
  document.body.append(no);
  no.showModal();
  return () => no.close();
}

export const botao = (texto, onclick, className = '') => el('button', { type: 'button', onclick, className }, texto);
export const paragrafos = (texto) => texto.split(/\n\s*\n/).map((p) => el('p', {}, p.trim()));
export const data = (iso) => iso.slice(0, 10).split('-').reverse().join('/');
export const decimal = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
