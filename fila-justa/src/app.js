import express from 'express';
import { fileURLToPath } from 'node:url';
import { historico, meusLeads, painelDoGestor } from './consultas.js';
import { cadastrar, redefinirSenha, trocarSenha } from './equipe.js';
import { ErroDeRegra } from './erro.js';
import { cabecalhos, exigirMesmaOrigem, limite, so, tratarErro } from './protecao.js';
import { apagarCookie, entrar, gravarCookie, sair, usuarioDaSessao } from './sessao.js';
import { conferirAssinatura, lerLead } from './webhook.js';

export function criarApp(db, fila, { segredo, producao = false, proxies = 0, tentativasDeLogin = 10, agora = () => new Date() }) {
  const app = express();
  app.set('trust proxy', proxies);
  app.use(cabecalhos(producao));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  // Quem chama aqui é outro sistema, sem cookie: a garantia é a assinatura. O corpo fica
  // como chegou, porque um JSON remontado teria outra assinatura.
  app.post('/webhook/leads', limite({ minutos: 1, maximo: 600 }), express.raw({ type: () => true, limit: '20kb' }), (req, res) => {
    const corpo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!conferirAssinatura(segredo, req.get('x-assinatura'), corpo, agora())) throw new ErroDeRegra('Assinatura inválida.', 401);
    const { id, repetido } = fila.receber(lerLead(corpo));
    res.status(repetido ? 200 : 201).json({ id, repetido });
  });

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', limite({ minutos: 1, maximo: 300 }), exigirMesmaOrigem, express.json({ limit: '10kb' }));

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
  app.get('/api/eu', ({ usuario: { nome, perfil, provisoria } }, res) => res.json({ nome, perfil, provisoria: Boolean(provisoria) }));
  app.post('/api/senha', limite({ minutos: 15, maximo: tentativasDeLogin, soFalhas: true }), async (req, res) => {
    await trocarSenha(db, req.usuario.id, req.body?.atual, req.body?.nova);
    apagarCookie(res, producao);
    res.json({ ok: true });
  });
  // Com a senha provisória, que o gestor conhece, só dá para criar a definitiva.
  app.use('/api', (req, res, next) => {
    if (req.usuario.provisoria) throw new ErroDeRegra('Crie a sua senha para continuar.', 403);
    next();
  });

  app.get('/api/meus-leads', so('consultor'), (req, res) => res.json(meusLeads(db, req.usuario.id)));
  for (const acao of ['aceitar', 'passar', 'encerrar']) {
    app.post(`/api/leads/:id/${acao}`, so('consultor'), (req, res) => {
      fila[acao](req.usuario.id, id(req));
      res.json({ ok: true });
    });
  }

  app.get('/api/painel', so('gestor'), (req, res) => res.json(painelDoGestor(db)));
  app.get('/api/leads/:id', so('gestor'), (req, res) => res.json(historico(db, id(req))));
  app.post('/api/leads/:id/atribuir', so('gestor'), (req, res) => {
    const consultor = req.body?.consultor;
    if (!Number.isInteger(consultor)) throw new ErroDeRegra('Escolha um consultor.');
    fila.atribuir(req.usuario.id, id(req), consultor);
    res.json({ ok: true });
  });
  app.put('/api/consultores/:id', so('gestor'), (req, res) => {
    fila.ajustar(id(req), req.body ?? {});
    res.json({ ok: true });
  });
  app.post('/api/consultores', so('gestor'), async (req, res) => {
    const criado = await cadastrar(db, req.body ?? {});
    fila.distribuir(); // pode haver lead esperando alguém como esta pessoa
    res.status(201).json(criado);
  });
  app.post('/api/consultores/:id/senha', so('gestor'), async (req, res) => res.json(await redefinirSenha(db, id(req))));
  app.post('/api/leads/:id/apagar', so('gestor'), (req, res) => res.json({ apagados: fila.apagarCliente(id(req)) }));

  app.use(['/api', '/webhook'], () => {
    throw new ErroDeRegra('Endereço não encontrado.', 404);
  });
  app.use(tratarErro);
  return app;
}

function id(req) {
  if (!/^[1-9]\d{0,9}$/.test(req.params.id)) throw new ErroDeRegra('Endereço não encontrado.', 404);
  return Number(req.params.id);
}

const textoCurto = (valor) => typeof valor === 'string' && valor.length > 0 && valor.length <= 200;
