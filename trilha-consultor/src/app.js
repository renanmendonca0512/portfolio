import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { SQL_RESULTADO, equipe, resultado } from './analise.js';
import { abrirParaEdicao, excluirRascunho, listarParaEdicao, publicar, salvarRascunho } from './edicao.js';
import { ErroDeRegra } from './erro.js';
import { cadastrar, editar, listarPessoas, redefinirSenha, trocarSenha } from './pessoas.js';
import { apagarCookie, entrar, gravarCookie, sair, usuarioDaSessao } from './sessao.js';
import { abrirTrilha, listarTrilhas, marcarLida, responderQuiz } from './trilhas.js';
import { importarVendas, resumoDasVendas } from './vendas.js';

export function criarApp(db, { producao = false, proxies = 0, tentativasDeLogin = 10 } = {}) {
  const app = express();
  app.set('trust proxy', proxies);
  app.use(helmet({ contentSecurityPolicy: politicaDeConteudo(producao), strictTransportSecurity: producao }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', limite({ minutos: 1, maximo: 300 }), exigirMesmaOrigem);
  // O arquivo de vendas é maior, e só é lido depois de conferir que quem envia é admin.
  const json = express.json({ limit: '500kb' });
  app.use('/api', (req, res, next) => (req.path === '/admin/vendas' ? next() : json(req, res, next)));

  app.post('/api/entrar', limite({ minutos: 15, maximo: tentativasDeLogin, soFalhas: true }), async (req, res) => {
    const { email, senha } = req.body ?? {};
    if (!textoCurto(email) || !textoCurto(senha)) throw new ErroDeRegra('Informe e-mail e senha.');
    const token = await entrar(db, email, senha);
    if (!token) throw new ErroDeRegra('E-mail ou senha incorretos.', 401);
    gravarCookie(res, token, producao);
    res.json({ ok: true });
  });
  app.post('/api/sair', (req, res) => {
    sair(db, req);
    apagarCookie(res, producao);
    res.json({ ok: true });
  });

  // Daqui para baixo, só com sessão válida.
  app.use('/api', (req, res, next) => {
    req.usuario = usuarioDaSessao(db, req);
    if (!req.usuario) throw new ErroDeRegra('Entre para continuar.', 401);
    next();
  });
  app.get('/api/eu', ({ usuario: { id: eu, nome, perfil, unidade, provisoria } }, res) =>
    res.json({ id: eu, nome, perfil, unidade, provisoria: Boolean(provisoria) }));
  app.post('/api/senha', limite({ minutos: 15, maximo: tentativasDeLogin, soFalhas: true }), async (req, res) => {
    await trocarSenha(db, req.usuario.id, req.body?.atual, req.body?.nova);
    apagarCookie(res, producao);
    res.json({ ok: true });
  });
  // Com a senha provisória, que o admin conhece, só dá para criar a definitiva.
  app.use('/api', (req, res, next) => {
    if (req.usuario.provisoria) throw new ErroDeRegra('Crie a sua senha para continuar.', 403);
    next();
  });

  // Consultor
  const consultor = so('consultor');
  app.get('/api/trilhas', consultor, (req, res) => res.json(listarTrilhas(db, req.usuario.id)));
  app.get('/api/trilhas/:id', consultor, (req, res) => res.json(abrirTrilha(db, req.usuario.id, id(req))));
  app.post('/api/aulas/:id/lida', consultor, (req, res) => {
    marcarLida(db, req.usuario.id, id(req));
    res.json({ ok: true });
  });
  app.post('/api/trilhas/:id/respostas', consultor, (req, res) => {
    const respostas = req.body?.respostas;
    if (!Array.isArray(respostas) || respostas.some((r) => r === null || typeof r !== 'object')) {
      throw new ErroDeRegra('Formato de resposta inválido.');
    }
    res.json(responderQuiz(db, req.usuario.id, id(req), respostas));
  });

  // Gestor vê a própria unidade (unidade_id); o admin não tem unidade e vê todas.
  app.get('/api/equipe', so('gestor', 'admin'), (req, res) => res.json(equipe(db, req.usuario.unidade_id)));

  // Admin
  app.use('/api/admin', so('admin'));
  app.get('/api/admin/pessoas', (req, res) => res.json(listarPessoas(db)));
  app.post('/api/admin/pessoas', async (req, res) => res.status(201).json(await cadastrar(db, req.body)));
  app.put('/api/admin/pessoas/:id', (req, res) => {
    editar(db, req.usuario.id, id(req), req.body);
    res.json({ ok: true });
  });
  app.post('/api/admin/pessoas/:id/senha', async (req, res) => res.json(await redefinirSenha(db, id(req))));
  app.get('/api/admin/vendas', (req, res) => res.json(resumoDasVendas(db)));
  app.post('/api/admin/vendas', express.json({ limit: '5mb' }), (req, res) => res.json(importarVendas(db, req.body)));
  app.get('/api/admin/resultado.sql', (req, res) => res.type('text/plain').send(SQL_RESULTADO));
  app.get('/api/admin/resultado/:id', (req, res) => res.json(resultado(db, id(req))));
  app.get('/api/admin/trilhas', (req, res) => res.json(listarParaEdicao(db)));
  app.get('/api/admin/trilhas/:id', (req, res) => res.json(abrirParaEdicao(db, id(req))));
  app.post('/api/admin/trilhas', (req, res) => res.status(201).json({ id: salvarRascunho(db, null, req.body) }));
  app.put('/api/admin/trilhas/:id', (req, res) => res.json({ id: salvarRascunho(db, id(req), req.body) }));
  app.post('/api/admin/trilhas/:id/publicar', (req, res) => {
    publicar(db, id(req));
    res.json({ ok: true });
  });
  app.delete('/api/admin/trilhas/:id', (req, res) => {
    excluirRascunho(db, id(req));
    res.json({ ok: true });
  });

  app.use('/api', () => {
    throw new ErroDeRegra('Endereço não encontrado.', 404);
  });

  app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    const status = erro.status >= 400 && erro.status < 500 ? erro.status : 500;
    if (status === 500) console.error(erro);
    const mensagem = erro instanceof ErroDeRegra ? erro.message : status === 500 ? 'Algo deu errado. Tente de novo.' : 'Pedido inválido.';
    res.status(status).json({ erro: mensagem });
  });
  return app;
}

const so = (...perfis) => (req, res, next) => {
  if (!perfis.includes(req.usuario.perfil)) throw new ErroDeRegra('Seu perfil não tem acesso a isto.', 403);
  next();
};

function id(req) {
  if (!/^[1-9]\d{0,9}$/.test(req.params.id)) throw new ErroDeRegra('Endereço não encontrado.', 404);
  return Number(req.params.id);
}

// Barra formulários de outros sites (CSRF). Reforça o SameSite do cookie.
function exigirMesmaOrigem(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origem = req.get('origin');
  if (!origem || !URL.canParse(origem) || new URL(origem).host !== req.get('host')) {
    throw new ErroDeRegra('Origem não permitida.', 403);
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
      connectSrc: ["'self'"],
      formAction: ["'self'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
      ...(producao && { upgradeInsecureRequests: [] }),
    },
  };
}

const textoCurto = (valor) => typeof valor === 'string' && valor.length > 0 && valor.length <= 200;
