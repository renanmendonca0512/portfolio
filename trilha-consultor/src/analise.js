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
  return { dias, ...comparar(db.todos(SQL_RESULTADO, { trilha: trilhaId, dias })) };
}

// Diferença das diferenças. Cada linha é uma pessoa numa janela: { janela, pessoa, fez, antes, depois }.
//
// Dentro de cada janela, o quanto quem fez mudou menos o quanto os outros mudaram nas mesmas
// datas. O efeito é a média dessas diferenças.
//
// A mesma pessoa aparece em várias janelas, então as linhas não são independentes e a margem
// comum sairia estreita demais. Aqui ela vem de refazer a conta sem cada pessoa, uma por vez
// (jackknife): se tirar alguém muda muito o resultado, a margem cresce.
export function comparar(linhas) {
  const janelas = [...Map.groupBy(linhas, (l) => l.janela).values()]
    .map((todas) => ({ quem: todas.find((l) => l.fez), outros: todas.filter((l) => !l.fez) }))
    .filter((j) => j.quem && j.outros.length); // sem ninguém para comparar, a janela não diz nada
  const pessoas = new Set(janelas.flatMap((j) => j.outros.map((l) => l.pessoa)));
  const grupo = (quantas, lado) => {
    const [antes, depois] = ['antes', 'depois'].map((quando) => media(janelas.map((j) => media(lado(j).map((l) => l[quando])))));
    return { pessoas: quantas, antes, depois, variacao: janelas.length ? depois - antes : null };
  };
  const fizeram = grupo(janelas.length, (j) => [j.quem]), outros = grupo(pessoas.size, (j) => j.outros);
  const menor = Math.min(janelas.length, pessoas.size);
  if (menor < MINIMO_DE_PESSOAS) return { fizeram, outros, conclusao: 'poucas_pessoas' };

  const diferenca = efeito(janelas);
  const todos = [...new Set([...pessoas, ...janelas.map((j) => j.quem.pessoa)])];
  const semCada = todos.map((pessoa) => efeito(janelas, pessoa));
  const centro = media(semCada);
  const erro = Math.sqrt(((todos.length - 1) / todos.length) * semCada.reduce((s, x) => s + (x - centro) ** 2, 0));
  const margem = t95(menor - 1) * erro;
  const conclusao = diferenca - margem > 0 ? 'melhorou' : diferenca + margem < 0 ? 'piorou' : 'incerto';
  return { fizeram, outros, diferenca, margem, conclusao };
}

function efeito(janelas, fora = null) {
  const mudou = (l) => l.depois - l.antes;
  return media(janelas.flatMap(({ quem, outros }) => {
    const restantes = outros.filter((l) => l.pessoa !== fora);
    return quem.pessoa === fora || !restantes.length ? [] : [mudou(quem) - media(restantes.map(mudou))];
  }));
}

const media = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);

// Valor crítico da t de Student (95%, dois lados), pela expansão de Cornish-Fisher.
// Com 9 graus de liberdade ou mais, erra menos de 0,001.
function t95(gl) {
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * gl) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * gl ** 2)
    + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * gl ** 3);
}
