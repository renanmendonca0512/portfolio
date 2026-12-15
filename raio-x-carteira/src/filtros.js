export class ErroDeEntrada extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem);
    this.status = status;
  }
}

const SEGMENTOS = ['imovel', 'auto', 'servicos'];

// Lê os filtros da URL. Tudo que não estiver no formato esperado é recusado.
export function lerFiltros(query, usuario) {
  return {
    unidade: unidadePermitida(inteiro(query.unidade, 'unidade'), usuario),
    segmento: segmento(query.segmento),
    desde: mes(query.desde, 'desde'),
    consultor: inteiro(query.consultor, 'consultor'),
    safra: mes(query.safra, 'safra'),
  };
}

// O gestor só enxerga a própria unidade, não importa o que venha na URL.
function unidadePermitida(pedida, usuario) {
  if (usuario.perfil === 'diretoria') return pedida;
  if (pedida !== null && pedida !== usuario.unidade_id) {
    throw new ErroDeEntrada('Você não tem acesso a essa unidade.', 403);
  }
  return usuario.unidade_id;
}

function inteiro(valor, campo) {
  if (vazio(valor)) return null;
  if (typeof valor !== 'string' || !/^[1-9]\d{0,8}$/.test(valor)) {
    throw new ErroDeEntrada(`Filtro "${campo}" inválido.`);
  }
  return Number(valor);
}

function segmento(valor) {
  if (vazio(valor)) return null;
  if (!SEGMENTOS.includes(valor)) throw new ErroDeEntrada('Filtro "segmento" inválido.');
  return valor;
}

// "2026-03" vira "2026-03-01".
function mes(valor, campo) {
  if (vazio(valor)) return null;
  if (typeof valor !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(valor)) {
    throw new ErroDeEntrada(`Filtro "${campo}" inválido. Use AAAA-MM.`);
  }
  return `${valor}-01`;
}

const vazio = (valor) => valor === undefined || valor === '';
