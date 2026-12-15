// Servidor de arquivos para abrir a página no computador. Publicado, o projeto é
// só um site estático: não há servidor recebendo dados.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('.', import.meta.url));
const PUBLICAS = ['pagina', 'src'].map((p) => RAIZ + p + sep);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const porta = Number(process.env.PORT) || 4350;

const servidor = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const arquivo = fileURLToPath(new URL(`.${pathname === '/' ? '/index.html' : pathname}`, import.meta.url));
    const liberado = arquivo === `${RAIZ}index.html` || PUBLICAS.some((pasta) => arquivo.startsWith(pasta));
    if (!liberado || !TIPOS[extname(arquivo)]) throw new Error('fora da lista');
    const conteudo = await readFile(arquivo);
    res.writeHead(200, {
      'Content-Type': `${TIPOS[extname(arquivo)]}; charset=utf-8`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    res.end(conteudo);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
});
servidor.listen(porta, '127.0.0.1', () => console.log(`Alerta de Cancelamento em http://localhost:${porta}`));
