// O pedaço do Node que a Trilha e a Fila Justa usam, feito com o que o navegador tem.
// O mapa de importação de cada página troca "node:crypto", "node:sqlite" e os outros por este arquivo.
import { hmac } from './terceiros/noble/hmac.js';
import { scrypt as scryptPuro } from './terceiros/noble/scrypt.js';
import { sha256 } from './terceiros/noble/sha2.js';

// ---- Buffer ----

const texto = new TextDecoder();
class Bytes extends Uint8Array {
  toString(formato = 'utf8') {
    if (formato === 'hex') return [...this].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (formato === 'base64url') {
      return btoa(String.fromCharCode(...this)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    }
    return texto.decode(this);
  }
}
const emBytes = (valor) => (typeof valor === 'string' ? new TextEncoder().encode(valor) : valor);

export const Buffer = {
  from: (valor, formato) => Bytes.from(formato === 'hex' ? (valor.match(/../g) ?? []).map((par) => parseInt(par, 16)) : emBytes(valor)),
  alloc: (tamanho) => new Bytes(tamanho),
  isBuffer: (valor) => valor instanceof Bytes,
};
globalThis.Buffer ??= Buffer;

// ---- node:crypto ----

const resumo = (conta) => {
  const partes = {
    update(valor) { conta.update(emBytes(valor)); return partes; },
    digest: (formato) => Bytes.from(conta.digest()).toString(formato),
  };
  return partes;
};
export const createHash = () => resumo(sha256.create());
export const createHmac = (_, segredo) => resumo(hmac.create(sha256, emBytes(segredo)));
export const randomBytes = (tamanho) => crypto.getRandomValues(new Bytes(tamanho));
export const randomUUID = () => crypto.randomUUID();
export const randomInt = (teto) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * teto);
export const timingSafeEqual = (a, b) => a.length === b.length && a.reduce((soma, x, i) => soma | (x ^ b[i]), 0) === 0;

// Custo bem menor que o do servidor, para não travar a página. Aqui a senha não protege
// nada: os dados são fictícios e ficam na aba de quem abriu.
export const scrypt = (senha, sal, tamanho, _, pronto) =>
  pronto(null, Bytes.from(scryptPuro(emBytes(senha), sal, { N: 1024, r: 8, p: 1, dkLen: tamanho })));

// ---- node:util, node:url, node:path, node:fs ----

export const promisify = (funcao) => (...args) =>
  new Promise((certo, errado) => funcao(...args, (erro, valor) => (erro ? errado(erro) : certo(valor))));
export const fileURLToPath = (url) => new URL(url).pathname;
export const dirname = (caminho) => caminho.slice(0, caminho.lastIndexOf('/'));
export const mkdirSync = () => {};

// O servidor lê os arquivos .sql na hora; o navegador só sabe baixar. Então a página baixa antes.
const arquivos = new Map();
export async function baixar(enderecos) {
  await Promise.all(enderecos.map(async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Não foi possível baixar ${url}.`);
    arquivos.set(String(url), await res.text());
  }));
}
export const readFileSync = (url) => arquivos.get(String(url));

// ---- node:sqlite ----

let sqlite, guardado = null, aberto;

// `bytes` é uma cópia do banco feita por `copiarBanco`. Sem ela, o banco começa vazio.
export async function prepararSqlite(iniciar, bytes = null) {
  sqlite = await iniciar();
  guardado = bytes;
}
export const copiarBanco = () => sqlite.capi.sqlite3_js_db_export(aberto.pointer);

export class DatabaseSync {
  #db;
  constructor() {
    this.#db = aberto = new sqlite.oo1.DB(':memory:');
    if (!guardado) return;
    const { capi, wasm } = sqlite;
    const copia = wasm.allocFromTypedArray(guardado);
    this.#db.checkRc(capi.sqlite3_deserialize(
      this.#db.pointer, 'main', copia, guardado.length, guardado.length,
      capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
    ));
  }
  exec(sql) { this.#db.exec(sql); }
  close() { this.#db.close(); }

  prepare(sql) {
    const comando = this.#db.prepare(sql);
    const usar = (valores, fazer) => {
      try {
        if (valores.length) comando.bind(ajustar(valores));
        return fazer();
      } finally {
        comando.reset(true);
      }
    };
    return {
      all: (...valores) => usar(valores, () => {
        const linhas = [];
        while (comando.step()) linhas.push(comando.get({}));
        return linhas;
      }),
      get: (...valores) => usar(valores, () => (comando.step() ? comando.get({}) : undefined)),
      run: (...valores) => usar(valores, () => {
        comando.step();
        return { lastInsertRowid: sqlite.capi.sqlite3_last_insert_rowid(this.#db.pointer) };
      }),
    };
  }
}

// O Node aceita { lead: 1 } para ":lead"; esta biblioteca quer os dois-pontos no nome.
function ajustar(valores) {
  const [primeiro] = valores;
  if (primeiro === null || typeof primeiro !== 'object') return valores;
  return Object.fromEntries(Object.entries(primeiro).map(([nome, valor]) => [`:${nome}`, valor]));
}
