import { readFileSync } from 'node:fs';
import { CONSULTAS } from './consultas.js';

// O mesmo texto que roda no banco é o que aparece no botão "Ver SQL".
export const SQL = new Map(CONSULTAS.map((nome) =>
  [nome, readFileSync(new URL(`../sql/consultas/${nome}.sql`, import.meta.url), 'utf8')]));
