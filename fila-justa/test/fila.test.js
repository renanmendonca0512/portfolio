import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { abrirBanco } from '../src/banco.js';
import { historico } from '../src/consultas.js';
import { criarFila } from '../src/fila.js';
import { horaDeBrasilia } from '../src/regra.js';

// Quarta-feira, 16/12/2026, 10h em Brasília.
const INICIO = Date.parse('2026-12-16T13:00:00Z');
let db, fila, relogio, recebidos;

beforeEach(() => {
  db = abrirBanco();
  relogio = INICIO;
  recebidos = 0;
  fila = criarFila(db, { minutos: 5, agora: () => new Date(relogio) });
});

const passarMinutos = (n) => {
  relogio += n * 60_000;
  fila.distribuir();
};
const consultor = (nome, mudancas = {}) => {
  const c = { perfil: 'consultor', ativo: 1, limite: 10, segmentos: ['auto'], dias: [1, 2, 3, 4, 5], entra: '09:00', sai: '18:00', ...mudancas };
  return db.gravar(
    "insert into consultores (nome, email, senha_hash, perfil, ativo, limite, segmentos, dias, entra, sai) values (?, ?, '-', ?, ?, ?, ?, ?, ?, ?)",
    nome, `${nome}@exemplo.test`, c.perfil, c.ativo, c.limite, JSON.stringify(c.segmentos), JSON.stringify(c.dias), c.entra, c.sai,
  );
};
const lead = (mudancas = {}) => fila.receber({
  codigo: `c${++recebidos}`, conteudoHash: 'h', nome: 'Cliente', telefone: '11900000000', segmento: 'auto', origem: 'Site', ...mudancas,
}).id;
const ver = (id) => db.um('select situacao, consultor_id as com, responder_ate from leads where id = ?', id);
const ultima = (id) => historico(db, id).decisoes.at(-1);

test('com a mesma capacidade, reparte igual', () => {
  const ids = ['ana', 'bia', 'caio'].map((n) => consultor(n));
  const recebeu = Array.from({ length: 9 }, () => ver(lead()).com);
  for (const id of ids) assert.equal(recebeu.filter((r) => r === id).length, 3);
});

test('com capacidades diferentes, reparte na proporção em qualquer momento', () => {
  const limites = [5, 10, 25];
  const ids = limites.map((limite, i) => consultor(`c${i}`, { limite }));
  const total = { 0: 0, 1: 0, 2: 0 };
  for (let n = 1; n <= 40; n++) {
    total[ids.indexOf(ver(lead()).com)]++;
    // Garantia do método D'Hondt: ninguém recebe menos do que a sua parte arredondada para baixo.
    limites.forEach((limite, i) => assert.ok(total[i] >= Math.floor((n * limite) / 40), `${n} leads: ${JSON.stringify(total)}`));
  }
  assert.deepEqual(Object.values(total), limites);
  assert.equal(ver(lead()).situacao, 'aguardando');
});

test('cada motivo de exclusão é anotado, e todos aparecem juntos', () => {
  consultor('pausada', { ativo: 0, segmentos: ['imovel'] });
  consultor('folga', { dias: [0, 6] });
  consultor('noite', { entra: '19:00', sai: '22:00' });
  const cheia = consultor('cheia', { limite: 1 });
  assert.equal(ver(lead()).com, cheia);
  const espera = lead();
  assert.equal(ver(espera).situacao, 'aguardando');
  const motivos = Object.fromEntries(ultima(espera).avaliacao.map((c) => [c.nome, c.motivos]));
  assert.deepEqual(motivos, {
    pausada: ['está pausado', 'não atende este segmento'],
    folga: ['não trabalha hoje'],
    noite: ['fora do horário (19:00 às 22:00)'],
    cheia: ['já está no limite, que é 1'],
  });
});

test('sem resposta no prazo, passa para o próximo; depois dá a segunda chance', () => {
  const ana = consultor('ana', { limite: 20 });
  const bia = consultor('bia');
  const id = lead();
  assert.equal(ver(id).com, ana);
  passarMinutos(4.9);
  assert.equal(ver(id).com, ana);
  passarMinutos(0.1);
  assert.equal(ver(id).com, bia);
  passarMinutos(5);
  assert.equal(ver(id).com, ana);
  passarMinutos(5);
  passarMinutos(5);
  // Ninguém respondeu duas vezes: para de insistir e avisa o gestor.
  assert.equal(ver(id).situacao, 'aguardando');
  assert.match(ultima(id).avaliacao[0].motivos[0], /não respondeu 2 vezes/);
});

test('aceitar depois do prazo não vale, mesmo que a fila ainda não tenha girado', () => {
  const ana = consultor('ana', { limite: 20 });
  consultor('bia');
  const id = lead();
  relogio += 5 * 60_000;
  assert.throws(() => fila.aceitar(ana, id), /prazo venceu/);
});

test('quem passou adiante não recebe o mesmo lead de novo', () => {
  const ana = consultor('ana');
  const id = lead();
  fila.passar(ana, id);
  assert.equal(ver(id).situacao, 'aguardando');
  assert.deepEqual(ultima(id).avaliacao[0].motivos, ['já passou este lead']);
  assert.equal(ver(lead()).com, ana);
});

test('encerrar abre vaga, e quem chegou primeiro é atendido primeiro', () => {
  const ana = consultor('ana', { limite: 1 });
  const primeiro = lead();
  const segundo = lead();
  const terceiro = lead();
  fila.aceitar(ana, primeiro);
  fila.encerrar(ana, primeiro);
  assert.equal(ver(segundo).com, ana);
  assert.equal(ver(terceiro).situacao, 'aguardando');
});

test('ninguém mexe no lead dos outros', () => {
  const ana = consultor('ana', { limite: 20 });
  const bia = consultor('bia');
  const id = lead();
  for (const acao of ['aceitar', 'passar', 'encerrar']) assert.throws(() => fila[acao](bia, id), { status: 409 });
  fila.aceitar(ana, id);
  assert.throws(() => fila.aceitar(ana, id), { status: 409 });
  assert.throws(() => fila.passar(ana, id), { status: 409 });
});

test('lead da madrugada espera o expediente', () => {
  relogio = Date.parse('2026-12-19T03:00:00Z'); // sábado, meia-noite em Brasília
  const ana = consultor('ana');
  const id = lead();
  assert.equal(ver(id).situacao, 'aguardando');
  relogio = Date.parse('2026-12-21T11:59:00Z'); // segunda, 8h59
  fila.distribuir();
  assert.equal(ver(id).situacao, 'aguardando');
  passarMinutos(1);
  assert.equal(ver(id).com, ana);
});

test('esperar não enche o histórico de registros iguais', () => {
  consultor('ana', { ativo: 0 });
  const id = lead();
  for (let i = 0; i < 20; i++) passarMinutos(1);
  assert.equal(historico(db, id).decisoes.length, 1);
});

test('o mesmo código não entra duas vezes', () => {
  consultor('ana');
  const dados = { codigo: 'x1', conteudoHash: 'h1', nome: 'A', telefone: '11900000000', segmento: 'auto', origem: 'Site' };
  const primeira = fila.receber(dados);
  assert.deepEqual(fila.receber(dados), { id: primeira.id, repetido: true });
  assert.throws(() => fila.receber({ ...dados, conteudoHash: 'h2' }), { status: 409 });
  assert.equal(db.um('select count(*) as n from leads').n, 1);
});

test('atribuição do gestor passa por cima da regra e fica no nome dele', () => {
  const gestor = consultor('gil', { perfil: 'gestor' });
  consultor('ana');
  const bia = consultor('bia', { ativo: 0 });
  const id = lead();
  fila.atribuir(gestor, id, bia);
  assert.deepEqual({ ...ver(id) }, { situacao: 'aceito', com: bia, responder_ate: null });
  const { decisoes } = historico(db, id);
  assert.deepEqual(decisoes.map((d) => [d.resposta, d.feita_por]), [['retirado', null], ['aceitou', 'gil']]);
  assert.throws(() => fila.atribuir(gestor, id, bia), { status: 409 });
  assert.throws(() => fila.atribuir(gestor, lead(), gestor), { status: 404 });
});

test('baixar o limite não tira lead de ninguém, só para de mandar', () => {
  const ana = consultor('ana');
  const primeiro = lead();
  fila.aceitar(ana, primeiro);
  fila.ajustar(ana, { ativo: true, limite: 1 });
  assert.equal(ver(primeiro).com, ana);
  assert.equal(ver(lead()).situacao, 'aguardando');
  for (const limite of [0, 201, 1.5, '5', null]) assert.throws(() => fila.ajustar(ana, { ativo: true, limite }));
});

test('a hora é a de Brasília, em qualquer servidor', () => {
  assert.deepEqual(horaDeBrasilia(new Date('2026-12-16T02:30:00Z')), { dia: 2, hora: '23:30' });
  assert.deepEqual(horaDeBrasilia(new Date('2026-12-16T03:00:00Z')), { dia: 3, hora: '00:00' });
});
