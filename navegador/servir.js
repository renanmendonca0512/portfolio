// Abre o portfólio inteiro no computador, como o GitHub Pages faz: só arquivos.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = new URL('../', import.meta.url);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.sql': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.webp': 'image/webp', '.wasm': 'application/wasm', '.data': 'application/octet-stream',
};
const porta = Number(process.env.PORT) || 4301;

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const alvo = new URL(`.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`, RAIZ);
    const tipo = TIPOS[extname(alvo.pathname)];
    // Bancos, .env e dependências ficam fora da lista de tipos ou destas pastas.
    if (!tipo || !alvo.href.startsWith(RAIZ.href) || /\/(node_modules|\.|painel\/)/.test(alvo.pathname)) throw new Error('fora da lista');
    const conteudo = await readFile(fileURLToPath(alvo));
    res.writeHead(200, { 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(conteudo);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
}).listen(porta, '127.0.0.1', () => console.log(`Portfólio em http://localhost:${porta}`));
