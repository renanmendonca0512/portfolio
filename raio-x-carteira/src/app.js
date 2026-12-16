import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { COLUNAS_CSV, INDICADORES, criarConsultas } from './consultas.js';
import { paraCsv } from './csv.js';
import { ErroDeEntrada, lerFiltros } from './filtros.js';
import { gravarCarteira } from './gravar.js';
import { lerCarteira } from './importar.js';
import { apagarCookie, entrar, gravarCookie, sair, usuarioDaSessao } from './sessao.js';
import { SQL } from './sql.js';

export function criarApp(banco, { producao = false, proxies = 0, tentativasDeLogin = 10 } = {}) {
  const consultas = criarConsultas(banco, SQL);
  const app = express();
  app.set('trust proxy', proxies);
  app.use(helmet({ contentSecurityPolicy: politicaDeConteudo(producao), strictTransportSecurity: producao }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', limite({ minutos: 1, maximo: 300 }));
  app.use('/api', exigirMesmaOrigem);
  // A carteira importada é maior, e só é lida depois de conferir quem envia.
  const json = express.json({ limit: '5kb' });
  app.use((req, res, next) => (req.path === '/api/carteira' ? next() : json(req, res, next)));

  const limiteDeLogin = limite({ minutos: 15, maximo: tentativasDeLogin, soFalhas: true });
  app.post('/api/entrar', limiteDeLogin, async (req, res) => {
    const { email, senha } = req.body ?? {};
    if (!textoCurto(email) || !textoCurto(senha)) throw new ErroDeEntrada('Informe e-mail e senha.');
    const token = await entrar(banco, email, senha);
    if (!token) throw new ErroDeEntrada('E-mail ou senha incorretos.', 401);
    gravarCookie(res, token, producao);
    res.json({ ok: true });
  });

  app.post('/api/sair', async (req, res) => {
    await sair(banco, req);
    apagarCookie(res, producao);
    res.json({ ok: true });
  });

  // Daqui para baixo, só com sessão válida.
  app.use('/api', async (req, res, next) => {
    req.usuario = await usuarioDaSessao(banco, req);
    if (!req.usuario) throw new ErroDeEntrada('Entre para continuar.', 401);
    next();
  });

  app.get('/api/eu', async (req, res) => {
    const { nome, perfil } = req.usuario;
    res.json({ nome, perfil, ...(await consultas.opcoesDeFiltro(req.usuario)) });
  });

  app.get('/api/indicadores/:nome', async (req, res) => {
    if (!INDICADORES.includes(req.params.nome)) throw new ErroDeEntrada('Indicador não encontrado.', 404);
    res.json(await consultas.indicador(req.params.nome, lerFiltros(req.query, req.usuario)));
  });

  app.get('/api/cancelamentos', async (req, res) => {
    res.json(await consultas.listaDeCancelamentos(lerFiltros(req.query, req.usuario)));
  });

  app.get('/api/cancelamentos.csv', async (req, res) => {
    const linhas = await consultas.cancelamentos(lerFiltros(req.query, req.usuario));
    res.attachment('cancelamentos.csv').type('text/csv').send(paraCsv(linhas, COLUNAS_CSV));
  });

  // Troca a carteira inteira. Só a diretoria, que é quem enxerga todas as unidades.
  const soDiretoria = (req, res, next) => {
    if (req.usuario.perfil !== 'diretoria') throw new ErroDeEntrada('Só a diretoria pode importar a carteira.', 403);
    next();
  };
  app.post('/api/carteira', soDiretoria, express.json({ limit: '15mb' }), async (req, res) => {
    const nova = lerCarteira(req.body);
    res.json(await banco.transacao((consultar) => gravarCarteira(consultar, nova)));
  });

  app.get('/api/sql/:nome', (req, res) => {
    const sql = SQL.get(req.params.nome);
    if (!sql) throw new ErroDeEntrada('Consulta não encontrada.', 404);
    res.type('text/plain').send(sql);
  });

  app.use('/api', () => {
    throw new ErroDeEntrada('Endereço não encontrado.', 404);
  });

  app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    const status = erro.status >= 400 && erro.status < 500 ? erro.status : 500;
    if (status === 500) console.error(erro);
    const conhecido = erro instanceof ErroDeEntrada;
    res.status(status).json({
      erro: conhecido ? erro.message : status === 500 ? 'Algo deu errado. Tente de novo.' : 'Pedido inválido.',
    });
  });

  return app;
}

// Barra formulários de outros sites (CSRF). Reforça o SameSite do cookie.
function exigirMesmaOrigem(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origem = req.get('origin');
  if (!origem || !URL.canParse(origem) || new URL(origem).host !== req.get('host')) {
    throw new ErroDeEntrada('Origem não permitida.', 403);
  }
  next();
}

function limite({ minutos, maximo, soFalhas = false }) {
  return rateLimit({
    windowMs: minutos * 60_000,
    limit: maximo,
    skipSuccessfulRequests: soFalhas,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' },
  });
}

function politicaDeConteudo(producao) {
  return {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'"],
      connectSrc: ["'self'"],
      formAction: ["'self'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
      ...(producao && { upgradeInsecureRequests: [] }),
    },
  };
}

const textoCurto = (valor) => typeof valor === 'string' && valor.length > 0 && valor.length <= 200;
