// Copia do node_modules só o que o navegador usa do PGlite. A página online não busca código em
// outro site. Rodar depois de atualizar a versão no package.json.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const PACOTE = new URL('../node_modules/@electric-sql/pglite/', import.meta.url);
const DESTINO = new URL('../online/pglite/', import.meta.url);
rmSync(DESTINO, { recursive: true, force: true });
mkdirSync(DESTINO, { recursive: true });

const copiados = new Set();
function copiar(nome) {
  if (copiados.has(nome)) return;
  copiados.add(nome);
  if (!nome.endsWith('.js')) return copyFileSync(new URL(`dist/${nome}`, PACOTE), new URL(nome, DESTINO));
  // O mapa de depuração não vai junto, então a referência a ele também sai.
  const codigo = readFileSync(new URL(`dist/${nome}`, PACOTE), 'utf8').replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '\n');
  writeFileSync(new URL(nome, DESTINO), codigo);
  for (const [, outro] of codigo.matchAll(/(?:from|import)"\.\/([\w-]+\.js)"/g)) copiar(outro);
}
for (const nome of ['index.js', 'pglite.wasm', 'pglite.data', 'initdb.wasm']) copiar(nome);

copyFileSync(new URL('LICENSE', PACOTE), new URL('LICENSE', DESTINO));
const { version } = JSON.parse(readFileSync(new URL('package.json', PACOTE), 'utf8'));
writeFileSync(new URL('LEIA-ME.md', DESTINO), `# PGlite ${version}

Cópia sem alterações do pacote \`@electric-sql/pglite\`, só com os arquivos que o navegador usa.
Não é código deste projeto. A licença está em \`LICENSE\`. Gerada por \`scripts/copiar-pglite.js\`.
`);
console.log(`PGlite ${version}: ${copiados.size} arquivos em online/pglite.`);
