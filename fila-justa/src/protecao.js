import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { ErroDeRegra } from './erro.js';

export const cabecalhos = (producao) => helmet({
  strictTransportSecurity: producao,
  contentSecurityPolicy: {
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
  },
});

export const limite = ({ minutos, maximo, soFalhas = false }) => rateLimit({
  windowMs: minutos * 60_000,
  limit: maximo,
  skipSuccessfulRequests: soFalhas,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { erro: 'Muitos pedidos. Aguarde alguns minutos.' },
});

// Barra formulários de outros sites (CSRF). Reforça o SameSite do cookie.
export function exigirMesmaOrigem(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origem = req.get('origin');
  if (!origem || !URL.canParse(origem) || new URL(origem).host !== req.get('host')) {
    throw new ErroDeRegra('Origem não permitida.', 403);
  }
  next();
}

export const so = (perfil) => (req, res, next) => {
  if (req.usuario.perfil !== perfil) throw new ErroDeRegra('Seu perfil não tem acesso a isto.', 403);
  next();
};

export function tratarErro(erro, req, res, next) {
  if (res.headersSent) return next(erro);
  const status = erro.status >= 400 && erro.status < 500 ? erro.status : 500;
  if (status === 500) console.error(erro);
  const geral = status === 500 ? 'Algo deu errado. Tente de novo.' : 'Pedido inválido.';
  res.status(status).json({ erro: erro instanceof ErroDeRegra ? erro.message : geral });
}
