// Abre a versão online no computador, como o GitHub Pages faz: só arquivos, sem banco no servidor.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJETO = new URL('../', import.meta.url);
const RAIZ = fileURLToPath(PROJETO);
const PUBLICAS = ['online', 'public', 'src', 'sql'].map((p) => RAIZ + p + sep);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.data': 'application/octet-stream',
};
const porta = Number(process.env.PORT) || 4312;

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const arquivo = fileURLToPath(new URL(`.${pathname === '/' ? '/index.html' : pathname}`, PROJETO));
    const liberado = arquivo === `${RAIZ}index.html` || PUBLICAS.some((pasta) => arquivo.startsWith(pasta));
    if (!liberado || !TIPOS[extname(arquivo)]) throw new Error('fora da lista');
    const conteudo = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arquivo)], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(conteudo);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
}).listen(porta, '127.0.0.1', () => console.log(`Raio-X (versão online) em http://localhost:${porta}`));
