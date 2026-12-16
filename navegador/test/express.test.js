// As mesmas rotas no Express de verdade e na versão do navegador: as respostas têm de ser iguais.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import expressReal from 'express';
import expressDaqui from '../express.js';

function montar(express) {
  const app = express();
  const json = express.json({ limit: '1kb' });
  app.use('/api', (req, res, next) => { res.set('X-Passou', 'sim'); next(); });
  app.use('/api', (req, res, next) => (req.path === '/cru' ? next() : json(req, res, next)));
  app.post('/api/cru', express.raw({ type: () => true, limit: '20kb' }), (req, res) => res.json({ texto: req.body.toString('utf8') }));
  app.post('/api/eco', (req, res) => res.status(201).json({ corpo: req.body ?? null }));
  app.get('/api/itens/:id', (req, res) => res.json(req.params));
  app.post('/api/itens/:id/:acao', async (req, res) => res.json(req.params));
  app.get('/api/texto', (req, res) => res.type('text/plain').send('oi'));
  app.get('/api/falha', () => { throw Object.assign(new Error('com status'), { status: 409 }); });
  app.get('/api/falha-depois', async () => { throw new Error('assíncrona'); });
  app.use('/api/restrito', (req, res, next) => next(Object.assign(new Error('não pode'), { status: 403 })));
  app.get('/api/restrito/x', (req, res) => res.json('vazou'));
  app.use(['/api', '/outro'], () => { throw Object.assign(new Error('não achei'), { status: 404 }); });
  app.use((erro, req, res, next) => res.status(erro.status ?? 500).json({ erro: erro.status ? 'conhecido' : 'geral' }));
  return app;
}

let servidor, url;
const daqui = montar(expressDaqui);
before(async () => {
  servidor = montar(expressReal).listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  url = `http://localhost:${servidor.address().port}`;
});
after(() => { servidor.closeAllConnections(); servidor.close(); });

const json = { 'content-type': 'application/json' };
const pedidos = [
  ['GET', '/api/itens/7'], ['GET', '/api/itens/a%20b'], ['GET', '/api/itens'], ['POST', '/api/itens/7/aceitar'], ['POST', '/api/itens/7'],
  ['GET', '/api/texto'], ['GET', '/api/falha'], ['GET', '/api/falha-depois'], ['GET', '/api/restrito/x'], ['GET', '/apito/x'], ['GET', '/outro/x'],
  ['POST', '/api/eco', '{"a":1}', json], ['POST', '/api/eco', '{"a":', json], ['POST', '/api/eco', 'solto', { 'content-type': 'text/plain' }],
  ['POST', '/api/eco', JSON.stringify('x'.repeat(2_000)), json], ['POST', '/api/cru', '{"a": 1 }', json], ['POST', '/api/eco'],
];
for (const [metodo, caminho, corpo, cabecalhos = {}] of pedidos) {
  test(`${metodo} ${caminho} ${(corpo ?? '').slice(0, 12)}`, async () => {
    const real = await fetch(url + caminho, { method: metodo, body: corpo, headers: cabecalhos });
    const nosso = await daqui.atender({ metodo, caminho, corpo, cabecalhos });
    assert.equal(nosso.status, real.status);
    // A página de erro padrão do Express, em HTML, não é imitada.
    if (real.headers.get('content-type')?.includes('html')) return;
    assert.equal(nosso.corpo, await real.text());
    assert.equal(nosso.cabecalhos['x-passou'], real.headers.get('x-passou') ?? undefined);
  });
}
