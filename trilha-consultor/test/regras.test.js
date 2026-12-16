import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { comparar, equipe, resultado } from '../src/analise.js';
import { abrirBanco } from '../src/banco.js';
import { lerData } from '../src/datas.js';
import { abrirParaEdicao, excluirRascunho, publicar, salvarRascunho } from '../src/edicao.js';
import { abrirTrilha, listarTrilhas, marcarLida, responderQuiz } from '../src/trilhas.js';
import { importarVendas } from '../src/vendas.js';

const RASCUNHO = {
  titulo: 'Teste', descricao: 'Trilha de teste',
  aulas: [{ titulo: 'A1', texto: 'um' }, { titulo: 'A2', texto: 'dois' }],
  questoes: [1, 2, 3].map((n) => ({ enunciado: `Q${n}`, explicacao: `E${n}`, alternativas: ['certa', 'errada'], correta: 0 })),
};
let db, ana, trilha;

beforeEach(() => {
  db = abrirBanco();
  db.gravar("insert into unidades (id, nome) values (1, 'Norte'), (2, 'Sul')");
  ana = pessoa('Ana');
  trilha = salvarRascunho(db, null, RASCUNHO);
  publicar(db, trilha);
});

const pessoa = (nome, unidade = 1) =>
  db.gravar("insert into usuarios (nome, email, senha_hash, perfil, unidade_id) values (?, ?, 'x', 'consultor', ?)", nome, `${nome.toLowerCase()}@t.test`, unidade);
const lerTudo = (quem) => abrirTrilha(db, quem, trilha).aulas.forEach((a) => marcarLida(db, quem, a.id));
const respostas = (quantasCertas) => abrirTrilha(db, ana, trilha).quiz.map((q, i) => ({
  questao: q.id,
  alternativa: q.alternativas.find((a) => a.texto === (i < quantasCertas ? 'certa' : 'errada')).id,
}));

test('o quiz só abre depois de todas as aulas', () => {
  const [a1, a2] = abrirTrilha(db, ana, trilha).aulas;
  assert.equal(abrirTrilha(db, ana, trilha).quiz, null);
  marcarLida(db, ana, a1.id);
  assert.throws(() => responderQuiz(db, ana, trilha, []), /Leia todas/);
  marcarLida(db, ana, a2.id);
  marcarLida(db, ana, a2.id); // clicar duas vezes não conta em dobro
  assert.equal(listarTrilhas(db, ana)[0].lidas, 2);
  assert.equal(abrirTrilha(db, ana, trilha).quiz.length, 3);
});

test('a resposta certa não vaza antes da aprovação', () => {
  lerTudo(ana);
  const enviado = JSON.stringify(abrirTrilha(db, ana, trilha));
  assert.doesNotMatch(enviado, /correta|explicacao|E1/);
  const reprovada = responderQuiz(db, ana, trilha, respostas(2)); // 67%, abaixo de 70%
  assert.equal(reprovada.aprovado, false);
  assert.doesNotMatch(JSON.stringify(reprovada), /explicacao/);
  const aprovada = responderQuiz(db, ana, trilha, respostas(3));
  assert.equal(aprovada.aprovado, true);
  assert.equal(aprovada.questoes[0].explicacao, 'E1');
});

test('três tentativas por dia, e nenhuma depois de concluir', () => {
  lerTudo(ana);
  const agora = new Date('2026-06-10T10:00:00Z');
  for (let i = 0; i < 3; i++) responderQuiz(db, ana, trilha, respostas(0), agora);
  assert.throws(() => responderQuiz(db, ana, trilha, respostas(3), agora), /tentativas por dia/);
  assert.equal(responderQuiz(db, ana, trilha, respostas(3), new Date('2026-06-11T10:00:01Z')).aprovado, true);
  assert.throws(() => responderQuiz(db, ana, trilha, respostas(3), new Date('2026-07-01')), /já concluiu/);
});

test('respostas incompletas, repetidas ou trocadas não viram tentativa', () => {
  lerTudo(ana);
  const certas = respostas(3);
  const ruins = [
    [], certas.slice(1), [...certas, certas[0]], [certas[0], certas[0], certas[2]],
    [{ ...certas[0], alternativa: certas[1].alternativa }, certas[1], certas[2]],
    [{ ...certas[0], alternativa: 'x' }, certas[1], certas[2]],
  ];
  for (const r of ruins) assert.throws(() => responderQuiz(db, ana, trilha, r), /Responda todas/);
  assert.equal(abrirTrilha(db, ana, trilha).tentativas.length, 0);
});

test('trilha publicada não muda nem some', () => {
  assert.throws(() => salvarRascunho(db, trilha, RASCUNHO), /não muda/);
  assert.throws(() => excluirRascunho(db, trilha), /não muda/);
  assert.throws(() => publicar(db, trilha), /não muda/);
});

test('rascunho fica invisível para o consultor e guarda o que foi salvo', () => {
  const id = salvarRascunho(db, null, { ...RASCUNHO, titulo: 'Nova' });
  assert.throws(() => abrirTrilha(db, ana, id), /não encontrada/);
  const [aula] = db.todos('select id from aulas where trilha_id = ?', id);
  assert.throws(() => marcarLida(db, ana, aula.id), /não encontrada/);

  const aberta = abrirParaEdicao(db, id);
  aberta.questoes[0].correta = 1;
  salvarRascunho(db, id, aberta);
  assert.equal(abrirParaEdicao(db, id).questoes[0].correta, 1);
  assert.equal(abrirParaEdicao(db, id).aulas.length, 2);
});

test('rascunho com defeito é recusado e o anterior continua inteiro', () => {
  const id = salvarRascunho(db, null, RASCUNHO);
  const questao = RASCUNHO.questoes[0];
  const ruins = [
    { ...RASCUNHO, titulo: ' ' },
    { ...RASCUNHO, questoes: [{ ...questao, correta: 5 }] },
    { ...RASCUNHO, questoes: [{ ...questao, alternativas: ['a', 'a'] }] },
    { ...RASCUNHO, questoes: [{ ...questao, alternativas: ['só uma'] }] },
    { ...RASCUNHO, aulas: [null] },
    undefined,
  ];
  for (const r of ruins) assert.throws(() => salvarRascunho(db, id, r), { name: 'Error', status: 400 });
  assert.equal(abrirParaEdicao(db, id).questoes.length, 3);
  assert.throws(() => publicar(db, salvarRascunho(db, null, { ...RASCUNHO, aulas: [] })), /precisa de aula/);
});

test('a equipe vem filtrada, e só a primeira tentativa conta como dificuldade', () => {
  pessoa('Bia', 2);
  lerTudo(ana);
  responderQuiz(db, ana, trilha, respostas(2));
  responderQuiz(db, ana, trilha, respostas(0));
  const norte = equipe(db, 1);
  assert.deepEqual(norte.pessoas.map((p) => p.nome), ['Ana']);
  assert.equal(norte.pessoas[0].trilhas[0].tentativas, 2);
  assert.deepEqual(norte.dificeis.map((q) => [q.enunciado, q.respostas, q.erros]), [['Q3', 1, 1]]);
  assert.equal(equipe(db, 2).dificeis.length, 0);
  assert.equal(equipe(db, null).pessoas.length, 2);
});

test('antes e depois usa as mesmas datas para os dois grupos', () => {
  db.gravar("insert into cobertura values (1, '2026-01-01', '2026-12-31')");
  const bia = pessoa('Bia');
  const caio = pessoa('Caio');
  const vender = (quem, ...datas) => datas.forEach((d) => db.gravar('insert into vendas (usuario_id, vendida_em) values (?, ?)', quem, d));
  const concluir = (quem, em) => db.gravar('insert into tentativas (usuario_id, trilha_id, acertos, total, aprovado, em) values (?, ?, 3, 3, 1, ?)', quem, trilha, `${em}T12:00:00.000Z`);
  concluir(ana, '2026-06-10');
  concluir(caio, '2026-12-28'); // sem 10 dias de vendas depois: não entra como quem fez

  vender(ana, '2026-05-31', '2026-06-09', '2026-06-10', '2026-06-19', '2026-06-20', '2026-05-30');
  vender(bia, '2026-06-01', '2026-06-15', '2026-06-16', '2026-07-01');

  const r = resultado(db, trilha, 10);
  assert.deepEqual([r.fizeram.pessoas, r.fizeram.antes, r.fizeram.depois], [1, 2, 2]);
  assert.deepEqual([r.outros.pessoas, r.outros.antes, r.outros.depois], [2, 0.5, 1]);
  assert.equal(r.conclusao, 'poucas_pessoas');
});

// Uma equipe inventada, sem efeito nenhum do curso a não ser `efeito`. As vendas de todos
// crescem com o mês, cada pessoa tem o seu ritmo, e cada uma conclui num mês diferente ou nunca.
function equipeInventada(sorteio, { efeito = 0, crescimento = (mes) => mes } = {}) {
  const pessoas = Array.from({ length: 45 }, (_, id) => ({
    id, ritmo: 4 + sorteio() * 4, conclui: sorteio() < 0.6 ? 2 + Math.floor(sorteio() * 8) : null,
    vendas: Array.from({ length: 12 }, () => sorteio() * 6),
  }));
  const vendeu = (p, mes) => p.ritmo + crescimento(mes) + p.vendas[mes] + (p.conclui !== null && mes >= p.conclui ? efeito : 0);
  return pessoas.filter((p) => p.conclui !== null).flatMap((dono) => pessoas
    .filter((p) => p === dono || p.conclui === null || p.conclui > dono.conclui)
    .map((p) => ({ janela: dono.id, pessoa: p.id, fez: Number(p === dono), antes: vendeu(p, dono.conclui - 1), depois: vendeu(p, dono.conclui) })));
}
function sortear(semente) {
  return () => {
    semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
    return semente / 2 ** 32;
  };
}

test('mercado que muda de repente não vira mérito do curso', () => {
  // Vinte concluem em abril, vinte em setembro, vinte nunca. As vendas de todos dobram em 15/09.
  const linhas = [];
  for (const [inicio, antes, depois] of [[0, 3, 3], [20, 3, 6]]) {
    for (let dono = inicio; dono < inicio + 20; dono++) {
      for (let p = inicio + 20; p < 60; p++) linhas.push({ janela: dono, pessoa: p, fez: 0, antes, depois });
      linhas.push({ janela: dono, pessoa: dono, fez: 1, antes, depois });
    }
  }
  const r = comparar(linhas);
  assert.deepEqual([r.diferenca, r.conclusao], [0, 'incerto']);
  assert.deepEqual([r.fizeram.pessoas, r.outros.pessoas], [40, 40]);
  assert.equal(r.fizeram.variacao, r.outros.variacao);
});

test('sem efeito, quase nunca acusa; com efeito, encontra o tamanho certo', () => {
  const vezes = 300;
  const salto = (mes) => (mes >= 6 ? 5 : 0);
  const rodar = (opcoes) => Array.from({ length: vezes }, (_, i) => comparar(equipeInventada(sortear(i + 1), opcoes)));
  const acusou = rodar({ crescimento: salto }).filter((r) => r.conclusao !== 'incerto').length / vezes;
  assert.ok(acusou < 0.08, `acusou efeito em ${(acusou * 100).toFixed(1)}% das equipes em que ele não existe`);

  const com = rodar({ crescimento: salto, efeito: 3 });
  assert.ok(com.filter((r) => r.conclusao === 'melhorou').length / vezes > 0.9);
  const cobriu = com.filter((r) => Math.abs(r.diferenca - 3) <= r.margem).length / vezes;
  assert.ok(cobriu > 0.92 && cobriu < 0.99, `a margem de 95% conteve o valor certo em ${(cobriu * 100).toFixed(1)}%`);
});

test('janela sem ninguém para comparar fica de fora', () => {
  const linhas = [{ janela: 1, pessoa: 1, fez: 1, antes: 0, depois: 100 }];
  assert.deepEqual([comparar(linhas).fizeram.pessoas, comparar(linhas).conclusao], [0, 'poucas_pessoas']);
  assert.equal(comparar([]).conclusao, 'poucas_pessoas');
});

const DIA = new Date('2026-12-15T15:00:00Z');
const importar = (linhas, desde = '2026-03-01', ate = '2026-03-31') =>
  importarVendas(db, { texto: ['nome;data;email', ...linhas].join('\r\n'), desde, ate }, DIA);
const vendasDe = (quem) => db.todos('select vendida_em from vendas where usuario_id = ? order by 1', quem).map((v) => v.vendida_em);

test('importar vendas troca o período, e repetir não duplica', () => {
  const arquivo = ['"Ana; a primeira";05/03/2026;ANA@t.test', 'Ana;2026-03-31;ana@t.test', ''];
  assert.deepEqual(importar(arquivo), { importadas: 2 });
  importar(arquivo);
  assert.deepEqual(vendasDe(ana), ['2026-03-05', '2026-03-31']);
  importar(['Ana;1/4/2026;ana@t.test'], '2026-04-01', '2026-04-30');
  importar(['Ana;06/03/2026;ana@t.test']);
  assert.deepEqual(vendasDe(ana), ['2026-03-06', '2026-04-01']);
  assert.deepEqual({ ...db.um('select desde, ate from cobertura') }, { desde: '2026-03-01', ate: '2026-04-30' });
});

test('uma linha errada barra o arquivo inteiro e diz onde está', () => {
  importar(['Ana;05/03/2026;ana@t.test']);
  const ruins = ['Ana;06/03/2026;ana@t.test', 'Zé;06/03/2026;ze@t.test', 'Ana;31/02/2026;ana@t.test', 'Ana;01/04/2026;ana@t.test', 'Ana'];
  assert.throws(() => importar(ruins), (erro) => {
    assert.equal(erro.status, 400);
    assert.match(erro.message, /Linha 3: "ze@t.test"[^]*Linha 4: "31\/02\/2026" não é uma data[^]*Linha 5: .*fora do período[^]*Linha 6/);
    return true;
  });
  assert.deepEqual(vendasDe(ana), ['2026-03-05']);
});

test('recusa o que faria dias sem informação parecerem dias sem vendas', () => {
  importar([]);
  assert.throws(() => importar([], '2026-05-02', '2026-05-31'), /intervalo sem dados/);
  assert.throws(() => importar([], '2026-12-01', '2026-12-15'), /até ontem/);
  assert.throws(() => importar([], '2026-04-30', '2026-04-01'), /período/);
  assert.throws(() => importarVendas(db, { texto: 'nome;dia\n', desde: '2026-03-01', ate: '2026-03-02' }, DIA), /colunas "email" e "data"/);
  for (const corpo of [undefined, {}, { texto: 5, desde: '2026-03-01', ate: '2026-03-02' }, { texto: 'x', desde: [], ate: {} }]) {
    assert.throws(() => importarVendas(db, corpo, DIA), { status: 400 });
  }
});

test('quem entrou ou saiu no meio da janela não entra na comparação', () => {
  db.gravar("insert into cobertura (unica, desde, ate) values (1, '2026-01-01', '2026-12-01')");
  const [bia, caio, davi] = ['Bia', 'Caio', 'Davi'].map((n) => pessoa(n));
  db.gravar("update usuarios set entrou_em = '2026-05-20' where id = ?", bia);
  db.gravar("update usuarios set saiu_em = '2026-06-20' where id = ?", caio);
  db.gravar("update usuarios set entrou_em = '2026-04-11', saiu_em = '2026-08-09' where id = ?", davi);
  lerTudo(ana);
  responderQuiz(db, ana, trilha, respostas(3), new Date('2026-06-10T15:00:00Z')); // janela: 11/04 a 09/08
  assert.equal(resultado(db, trilha).fizeram.pessoas, 1);
  assert.equal(resultado(db, trilha).outros.pessoas, 1); // só davi
});

test('datas', () => {
  assert.equal(lerData('5/3/2026'), '2026-03-05');
  assert.equal(lerData('29/02/2024'), '2024-02-29');
  for (const ruim of ['', '29/02/2026', '2026-13-01', '2026-00-10', '00/01/2026', '03-05-2026', 'ontem']) assert.equal(lerData(ruim), null, ruim);
});
