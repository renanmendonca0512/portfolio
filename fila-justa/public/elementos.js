// Texto entra sempre como texto, nunca como HTML: o nome que vem no lead não consegue
// virar código na página.
export function el(tag, props = {}, ...filhos) {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}

export const botao = (texto, onclick, className = '') => el('button', { type: 'button', onclick, className }, texto);

export const campo = (texto, entrada) => el('label', { className: 'campo' }, el('span', {}, texto), entrada);

// Devolve a função que fecha. Esc também fecha, e o foco volta para onde estava.
export function janela(titulo, ...conteudo) {
  const no = el('dialog', {}, el('h2', {}, titulo), ...conteudo);
  no.onclose = () => no.remove();
  document.body.append(no);
  no.showModal();
  return () => no.close();
}

export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const SEGMENTOS = { imovel: 'Imóvel', auto: 'Auto', servicos: 'Serviços' };
export const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const telefone = (n) => n && `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}`;
