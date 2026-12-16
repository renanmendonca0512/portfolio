// O pedaço do Express que a Trilha e a Fila Justa usam. Não há rede: a página chama
// `app.atender(pedido)` e recebe a resposta.
const JSON_PADRAO = 100 * 1024;
const passar = (req, res, next) => next();

export default function express() {
  const camadas = [];
  const registrar = (metodo, exato) => (...args) => {
    const temCaminho = typeof args[0] === 'string' || Array.isArray(args[0]);
    const caminhos = temCaminho ? [args.shift()].flat() : ['/'];
    for (const fazer of args) camadas.push({ metodo, exato, caminhos, fazer });
  };

  async function atender({ metodo = 'GET', caminho, cabecalhos = {}, corpo = '' }) {
    const req = {
      method: metodo, headers: cabecalhos, texto: corpo, params: {}, path: caminho,
      get: (nome) => cabecalhos[nome.toLowerCase()],
    };
    const res = criarResposta();
    let erro = null;
    for (const { metodo: aceito, exato, caminhos, fazer } of camadas) {
      if ((aceito && aceito !== metodo) || (fazer.length === 4) !== Boolean(erro)) continue;
      const achado = caminhos.map((c) => comparar(c, caminho, exato)).find(Boolean);
      if (!achado) continue;
      req.params = achado.params;
      req.path = achado.resto;
      try {
        const seguiu = await chamar(fazer, erro, req, res);
        if (!seguiu) return res.final;
        erro = null;
      } catch (falha) {
        erro = falha;
      }
    }
    if (erro) throw erro;
    return { status: 404, cabecalhos: {}, corpo: '', cookies: {} };
  }

  return {
    set() {},
    use: registrar(null, false),
    get: registrar('GET', true),
    post: registrar('POST', true),
    put: registrar('PUT', true),
    delete: registrar('DELETE', true),
    atender,
  };
}

// Termina quando a função responde ou chama next(). Um erro, jogado ou passado a next(), sobe.
function chamar(fazer, erro, req, res) {
  return new Promise((pronto, falhou) => {
    const next = (falha) => (falha ? falhou(falha) : pronto(true));
    res.aoResponder = () => pronto(false);
    Promise.resolve()
      .then(() => (erro ? fazer(erro, req, res, next) : fazer(req, res, next)))
      .catch(falhou);
  });
}

function comparar(molde, caminho, exato) {
  if (molde === '/') return { params: {}, resto: caminho };
  const partes = molde.split('/'), recebidas = caminho.split('/');
  if (exato ? partes.length !== recebidas.length : partes.length > recebidas.length) return null;
  const params = {};
  for (const [i, parte] of partes.entries()) {
    if (parte.startsWith(':')) params[parte.slice(1)] = decodeURIComponent(recebidas[i]);
    else if (parte !== recebidas[i]) return null;
  }
  return { params, resto: exato ? caminho : `/${recebidas.slice(partes.length).join('/')}` };
}

function criarResposta() {
  const cabecalhos = {}, cookies = {};
  let status = 200;
  const res = {
    headersSent: false,
    set(nome, valor) { cabecalhos[nome.toLowerCase()] = valor; return res; },
    type: (tipo) => res.set('content-type', tipo),
    status(codigo) { status = codigo; return res; },
    cookie(nome, valor) { cookies[nome] = valor; return res; },
    clearCookie(nome) { cookies[nome] = null; return res; },
    json: (dados) => res.type('application/json').send(JSON.stringify(dados)),
    send(corpo) {
      res.headersSent = true;
      res.final = { status, cabecalhos, corpo, cookies };
      res.aoResponder();
    },
  };
  return res;
}

const recusar = (status, mensagem) => { throw Object.assign(new Error(mensagem), { status }); };
const bytes = { kb: 1024, mb: 1024 ** 2 };
const emNumero = (limite) => (limite ? parseInt(limite, 10) * bytes[limite.slice(-2)] : JSON_PADRAO);
const conferirTamanho = (texto, limite) => {
  if (new TextEncoder().encode(texto).length > emNumero(limite)) recusar(413, 'Grande demais.');
};

express.static = () => passar;
express.raw = ({ limit }) => (req, res, next) => {
  conferirTamanho(req.texto, limit);
  req.body = Buffer.from(req.texto);
  next();
};
express.json = ({ limit } = {}) => (req, res, next) => {
  if (req.texto && req.body === undefined && req.get('content-type') === 'application/json') {
    conferirTamanho(req.texto, limit);
    try {
      req.body = JSON.parse(req.texto);
    } catch {
      recusar(400, 'JSON inválido.');
    }
  }
  next();
};
