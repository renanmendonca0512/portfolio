import { lerSql } from './banco.js';
import { ErroDeRegra } from './erro.js';

// O que gestor e admin acompanham.

const SQL_EQUIPE = lerSql('equipe');
const SQL_DIFICEIS = lerSql('questoes-dificeis');
export const SQL_RESULTADO = lerSql('resultado');
const MINIMO_DE_PESSOAS = 10;

export function equipe(db, unidadeId) {
  const trilhas = db.todos('select id, titulo from trilhas where publicada_em is not null order by id');
  const pessoas = new Map();
  for (const { usuario_id: id, nome, unidade, ...situacao } of db.todos(SQL_EQUIPE, { unidade: unidadeId })) {
    if (!pessoas.has(id)) pessoas.set(id, { id, nome, unidade, trilhas: [] });
    pessoas.get(id).trilhas.push(situacao);
  }
  return { trilhas, pessoas: [...pessoas.values()], dificeis: db.todos(SQL_DIFICEIS, { unidade: unidadeId }) };
}

export function resultado(db, trilhaId, dias = 60) {
  if (!db.um('select 1 from trilhas where id = ? and publicada_em is not null', trilhaId)) {
    throw new ErroDeRegra('Trilha não encontrada.', 404);
  }
  const linhas = db.todos(SQL_RESULTADO, { trilha: trilhaId, dias });
  return { dias, ...comparar(linhas.filter((l) => l.fez), linhas.filter((l) => !l.fez)) };
}

// Diferença das diferenças: o quanto quem fez melhorou, menos o quanto quem não
// fez melhorou no mesmo período. A margem é a de 95% para duas amostras de
// tamanhos e variâncias diferentes (Welch).
export function comparar(fizeram, outros) {
  const grupo = (linhas) => {
    const variacoes = linhas.map((l) => l.depois - l.antes);
    return {
      pessoas: linhas.length,
      antes: media(linhas.map((l) => l.antes)),
      depois: media(linhas.map((l) => l.depois)),
      variacao: media(variacoes),
      erro2: variancia(variacoes) / linhas.length,
    };
  };
  const a = grupo(fizeram), b = grupo(outros);
  const semErro = ({ erro2, ...resto }) => resto;
  const base = { fizeram: semErro(a), outros: semErro(b) };
  if (Math.min(a.pessoas, b.pessoas) < MINIMO_DE_PESSOAS) return { ...base, conclusao: 'poucas_pessoas' };

  const diferenca = a.variacao - b.variacao;
  const erro2 = a.erro2 + b.erro2;
  const liberdade = erro2 ** 2 / (a.erro2 ** 2 / (a.pessoas - 1) + b.erro2 ** 2 / (b.pessoas - 1));
  const margem = erro2 === 0 ? 0 : t95(liberdade) * Math.sqrt(erro2);
  const conclusao = diferenca - margem > 0 ? 'melhorou' : diferenca + margem < 0 ? 'piorou' : 'incerto';
  return { ...base, diferenca, margem, conclusao };
}

const media = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);

function variancia(v) {
  const m = media(v);
  return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1);
}

// Valor crítico da t de Student (95%, dois lados), pela expansão de Cornish-Fisher.
// Com 9 graus de liberdade ou mais, erra menos de 0,001.
function t95(gl) {
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * gl) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * gl ** 2)
    + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * gl ** 3);
}
