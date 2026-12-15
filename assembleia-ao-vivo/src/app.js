import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { ErroDeRegra, criarAssembleia } from './assembleia.js';
import { mesmaOrigem } from './entrada.js';

export function criarApp(banco, { producao = false, proxies = 0, criacoesPorHora = 20 } = {}) {
  const app = express();
  app.set('trust proxy', proxies);
  app.use(helmet({ contentSecurityPolicy: politicaDeConteudo(producao), strictTransportSecurity: producao }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  const limite = rateLimit({
    windowMs: 3_600_000,
    limit: criacoesPorHora,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { erro: 'Muitas assembleias criadas. Tente mais tarde.' },
  });
  app.post('/api/assembleias', exigirMesmaOrigem, limite, express.json({ limit: '2kb' }), async (req, res) => {
    const { nome, cotas } = req.body ?? {};
    res.set('Cache-Control', 'no-store').status(201).json(await criarAssembleia(banco, { nome, cotas }));
  });

  app.use('/api', (req, res) => res.status(404).json({ erro: 'Endereço não encontrado.' }));
  app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    if (erro instanceof ErroDeRegra) return res.status(400).json({ erro: erro.message });
    const status = erro.status >= 400 && erro.status < 500 ? erro.status : 500;
    if (status === 500) console.error(erro);
    res.status(status).json({ erro: status === 500 ? 'Algo deu errado. Tente de novo.' : 'Pedido inválido.' });
  });
  return app;
}

function exigirMesmaOrigem(req, res, next) {
  if (mesmaOrigem(req)) return next();
  res.status(403).json({ erro: 'Origem não permitida.' });
}

// O drand está liberado porque cada navegador busca nele, por conta própria, o número do sorteio.
function politicaDeConteudo(producao) {
  return {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      connectSrc: ["'self'", 'https://api.drand.sh'],
      formAction: ["'none'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
      ...(producao && { upgradeInsecureRequests: [] }),
    },
  };
}
