import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { executar } from '../src/motor.js';

// Cada consulta roda aqui e no SQLite, com os mesmos dados. Os resultados têm que bater.

const colunas = (nomes) => nomes.split(' ').map((nome) => ({ nome }));
const tabelas = new Map([
  ['vendas', {
    colunas: colunas('id consultor_id segmento credito mes'),
    linhas: [
      [1, 1, 'auto', 80, '2026-01'], [2, 1, 'imovel', 300, '2026-01'], [3, 2, 'auto', 65.5, '2026-02'],
      [4, 2, 'imovel', null, '2026-02'], [5, 3, 'servicos', 20, '2026-03'], [6, null, 'auto', 90, '2026-03'],
      [7, 1, 'auto', 80, '2026-03'], [8, 9, null, 120, '2026-04'],
    ],
  }],
  ['consultores', {
    colunas: colunas('id nome unidade'),
    linhas: [[1, 'Ana', 'Norte'], [2, 'Beto', 'Sul'], [3, 'Clara', 'Norte'], [4, 'Davi', null]],
  }],
  ['unidades', { colunas: colunas('nome meta'), linhas: [['Norte', 400], ['Sul', 100], ['Oeste', 50]] }],
]);

const sqlite = new DatabaseSync(':memory:');
for (const [nome, tabela] of tabelas) {
  sqlite.exec(`create table ${nome} (${tabela.colunas.map((c) => c.nome).join(', ')})`);
  const inserir = sqlite.prepare(`insert into ${nome} values (${tabela.colunas.map(() => '?').join(', ')})`);
  for (const linha of tabela.linhas) inserir.run(...linha);
}

const linhasDe = (texto) => texto.trim().split('\n').map((s) => s.trim());

const consultas = linhasDe(`
  select * from vendas
  select v.*, c.nome from vendas v join consultores c on c.id = v.consultor_id
  select distinct segmento from vendas
  select id, credito * 2 + 1, -credito, id % 3 from vendas
  select id from vendas where credito > 70 and segmento = 'auto' or mes = '2026-04'
  select id from vendas where not (credito > 70 and segmento = 'auto')
  select id from vendas where credito is null or segmento is not null
  select id from vendas where consultor_id in (1, 3)
  select id from vendas where consultor_id not in (1, 3)
  select id from vendas where consultor_id not in (1, null)
  select id from vendas where consultor_id in (1, null)
  select id from vendas where credito between 65 and 90
  select id from vendas where credito not between 65 and 90
  select id from vendas where segmento like '%o%' and mes like '2026-0_'
  select id from vendas where segmento not like 'a%'
  select c.nome, v.id from consultores c left join vendas v on v.consultor_id = c.id
  select c.nome, v.id from consultores c left join vendas v on v.consultor_id = c.id and v.credito > 70
  select c.nome, v.id from consultores c left join vendas v on v.consultor_id = c.id and c.unidade = 'Sul'
  select c.nome, v.id from consultores c left join vendas v on v.consultor_id = c.id where v.credito > 70
  select c.nome from consultores c left join vendas v on v.consultor_id = c.id where v.id is null
  select c.nome, v.id from consultores c left join vendas v on v.consultor_id = c.id where c.unidade = 'Norte' and v.id is not null
  select a.nome, b.nome from consultores a join consultores b on a.id < b.id
  select v.id, c.nome, u.meta from vendas v join consultores c on c.id = v.consultor_id left join unidades u on u.nome = c.unidade
  select v.id, c.nome, u.meta from vendas v left join consultores c on c.id = v.consultor_id join unidades u on u.nome = c.unidade
  select v.id, u.nome from vendas v join unidades u on v.credito > u.meta and u.nome <> 'Oeste'
  select count(*), count(credito), sum(credito), avg(credito), min(mes), max(credito) from vendas
  select count(*), sum(credito), max(credito) from vendas where id > 100
  select segmento, count(*) from vendas where id > 100 group by segmento
  select segmento, count(*), sum(credito) from vendas group by segmento
  select segmento, count(distinct credito) from vendas group by segmento
  select mes, segmento, count(*) from vendas group by mes, segmento
  select upper(segmento) as s, count(*) as n from vendas group by s having count(*) > 1
  select substr('abcdef', -9), substr('abcdef', -6), substr('abcdef', -2), substr('abcdef', -1), substr('abcdef', 0), substr('abcdef', 1), substr('abcdef', 6), substr('abcdef', 9)
  select substr('abcdef', -9, -3), substr('abcdef', -9, -1), substr('abcdef', -9, 0), substr('abcdef', -9, 2), substr('abcdef', -9, 5), substr('abcdef', -6, -3), substr('abcdef', -6, -1), substr('abcdef', -6, 0), substr('abcdef', -6, 2), substr('abcdef', -6, 5), substr('abcdef', -2, -3), substr('abcdef', -2, -1), substr('abcdef', -2, 0), substr('abcdef', -2, 2), substr('abcdef', -2, 5), substr('abcdef', 0, -3), substr('abcdef', 0, -1), substr('abcdef', 0, 0), substr('abcdef', 0, 2), substr('abcdef', 0, 5), substr('abcdef', 1, -3), substr('abcdef', 1, -1), substr('abcdef', 1, 0), substr('abcdef', 1, 2), substr('abcdef', 1, 5), substr('abcdef', 3, -3), substr('abcdef', 3, -1), substr('abcdef', 3, 0), substr('abcdef', 3, 2), substr('abcdef', 3, 5), substr('abcdef', 9, -3), substr('abcdef', 9, -1), substr('abcdef', 9, 0), substr('abcdef', 9, 2), substr('abcdef', 9, 5)
  select substr(mes, 6) as m, sum(credito) / count(credito) as media from vendas group by 1
  select segmento from vendas group by segmento having sum(credito) > 100 and count(*) >= 2
  select c.unidade, count(v.id) as vendas, coalesce(sum(v.credito), 0) as total from consultores c left join vendas v on v.consultor_id = c.id group by c.unidade
  select case when credito >= 100 then 'alto' when credito >= 70 then 'medio' else 'baixo' end as faixa, count(*) from vendas group by faixa
  select id, case segmento when 'auto' then 1 when 'imovel' then 2 end from vendas
  select sum(case when segmento = 'auto' then credito else 0 end) from vendas
  select id, round(credito / 3, 2), abs(-id), length(segmento), trim('  x '), nullif(id, 3) from vendas
  select mes || '-' || segmento from vendas
  select 1 + 2 * 3 - 4, (1 + 2) * 3, 7 % 4, 10 - 4 - 3, 2 * -3
  select null = null, null is null, not null, null and 1 = 2, null or 1 = 1
  select distinct c.nome from consultores c join vendas v on v.consultor_id = c.id
  select s.n, s.total from (select segmento as n, sum(credito) as total from vendas group by segmento) s where s.total > 70
  select c.nome, t.n from consultores c left join (select consultor_id as id, count(*) as n from vendas group by consultor_id) t on t.id = c.id
  select n, count(*) from (select count(*) as n from vendas group by consultor_id) x group by n
  with t as (select consultor_id, sum(credito) as total from vendas group by consultor_id) select c.nome, t.total from t join consultores c on c.id = t.consultor_id
  with a as (select id, credito from vendas where credito > 70), b as (select id from a where credito < 200) select a.id, b.id from a left join b on a.id = b.id
  with vendas as (select nome from consultores) select * from vendas
  select id from vendas where consultor_id in (select id from consultores where unidade = 'Norte')
  select id from vendas where consultor_id not in (select id from consultores)
  select id from consultores where id not in (select consultor_id from vendas)
  select id from vendas where consultor_id not in (select id from consultores where id > 100)
  select id from vendas where credito > (select avg(credito) from vendas)
  select id, credito - (select min(credito) from vendas) from vendas
  select (select id from vendas where id > 100)
  select segmento, sum(credito) from vendas group by segmento having sum(credito) > (select avg(credito) from vendas)
  select id, count(*) over () from vendas
  select id, sum(credito) over (partition by segmento) from vendas
  select id, sum(credito) over (order by id), avg(credito) over (order by id desc) from vendas
  select id, sum(credito) over (partition by segmento order by mes) from vendas
  select id, count(credito) over (order by mes), max(credito) over (partition by consultor_id order by id) from vendas
  select id, row_number() over (partition by segmento order by id desc) from vendas
  select id, rank() over (order by mes), dense_rank() over (order by mes) from vendas
  select id, rank() over (), row_number() over (order by id) * 2 + 1 from vendas
  select id, lag(id) over (order by id), lead(id, 2, 0) over (partition by segmento order by id) from vendas
  select segmento, count(*), rank() over (order by count(*) desc) from vendas group by segmento
  select segmento, sum(count(*)) over () from vendas group by segmento
  select nome from (select c.nome, row_number() over (partition by c.unidade order by c.id) as n from consultores c) t where n = 1
`);

const comOrdem = linhasDe(`
  select id, credito from vendas where credito is not null order by credito desc, id
  select nome as n from consultores order by n desc limit 2
  select id from vendas order by id limit 3 offset 2
  select segmento, count(*) from vendas where segmento is not null group by segmento order by count(*) desc, 1
  select id from vendas where credito is not null order by -credito, id desc
  select distinct mes from vendas order by mes desc
  select id as credito from vendas order by credito desc
  select id from vendas order by row_number() over (order by id desc)
  select id, row_number() over (order by id desc) as n from vendas order by n limit 3
`);

function noSqlite(sql) {
  const consulta = sqlite.prepare(sql);
  consulta.setReturnArrays(true);
  return consulta.all().map((linha) => linha.map(normalizar));
}
const noMotor = (sql) => executar(sql, tabelas).linhas.map((linha) => linha.map(normalizar));

// O SQLite usa 1 e 0 para verdadeiro e falso.
function normalizar(v) {
  if (typeof v === 'boolean') return Number(v);
  return typeof v === 'number' ? Number(v.toFixed(9)) : v;
}
const semOrdem = (linhas) => linhas.map((l) => JSON.stringify(l)).sort();

for (const sql of consultas) {
  test(sql, () => assert.deepEqual(semOrdem(noMotor(sql)), semOrdem(noSqlite(sql))));
}
for (const sql of comOrdem) {
  test(sql, () => assert.deepEqual(noMotor(sql), noSqlite(sql)));
}

// Janelas sorteadas numa tabela com muitos empates. Onde o SQL deixa a ordem dos empatados em
// aberto, a ordem sorteada termina no id.
test('300 funções de janela sorteadas dão o mesmo resultado nos dois', () => {
  let semente = 11;
  const sorteio = (n) => {
    semente = (semente * 48271) % 2147483647;
    return semente % n;
  };
  const um = (opcoes) => opcoes[sorteio(opcoes.length)];
  const linhas = Array.from({ length: 60 }, (_, i) => [i + 1, um(['x', 'y', null]), sorteio(5), sorteio(4) ? sorteio(9) : null]);
  tabelas.set('pontos', { colunas: colunas('id g a b'), linhas });
  sqlite.exec('create table pontos (id, g, a, b)');
  const inserir = sqlite.prepare('insert into pontos values (?, ?, ?, ?)');
  for (const linha of linhas) inserir.run(...linha);

  for (let i = 0; i < 300; i++) {
    const exata = sorteio(2);
    const funcao = um(exata
      ? ['row_number()', 'lag(b)', 'lead(a, 2)', 'lag(b, 3, -1)']
      : ['rank()', 'dense_rank()', 'sum(b)', 'count(b)', 'count(*)', 'min(b)', 'max(a)', 'avg(a)']);
    const parte = um(['', 'partition by g ', 'partition by g, a ', 'partition by a % 2 ']);
    const ordem = um(exata ? ['order by a, id', 'order by a desc, id desc', 'order by id'] : ['', 'order by a', 'order by a desc', 'order by a % 3, id']);
    const sql = `select id, ${funcao} over (${parte}${ordem}) from pontos ${um(['', 'where b > 2', "where g = 'x' or a > 1"])}`;
    assert.deepEqual(semOrdem(noMotor(sql)), semOrdem(noSqlite(sql)), sql);
  }
});

// Monta filtros ao acaso e compara. Acha combinações que ninguém pensaria em escrever.
test('500 filtros sorteados dão o mesmo resultado nos dois', () => {
  let semente = 7;
  const sorteio = (n) => {
    semente = (semente * 48271) % 2147483647;
    return semente % n;
  };
  const um = (opcoes) => opcoes[sorteio(opcoes.length)];
  const numero = () => um(['v.id', 'v.credito', 'v.consultor_id', 'c.id', '2', '80', 'null', '(v.id + 1)', '(v.credito - v.id)']);
  const texto = () => um(['v.segmento', 'c.nome', 'c.unidade', "'auto'", "'Norte'", 'null']);
  const simples = () => um([
    () => `${numero()} ${um(['=', '<>', '<', '>=', '<='])} ${numero()}`,
    () => `${texto()} ${um(['=', '<>'])} ${texto()}`,
    () => `${um([numero, texto])()} is ${um(['', 'not '])}null`,
    () => `${numero()} ${um(['', 'not '])}in (${numero()}, ${numero()})`,
    () => `${numero()} ${um(['', 'not '])}between ${numero()} and ${numero()}`,
  ])();
  const filtro = (nivel) => {
    if (nivel === 0 || sorteio(3) === 0) return simples();
    const a = filtro(nivel - 1), b = filtro(nivel - 1);
    return um([`(${a} and ${b})`, `(${a} or ${b})`, `not (${a})`, `${a} and ${b}`]);
  };

  let comLinhas = 0;
  for (let i = 0; i < 500; i++) {
    const extra = um(['', ` and ${filtro(1)}`]);
    const sql = `select v.id, c.id from vendas v ${um(['join', 'left join'])} consultores c on c.id = v.consultor_id${extra} where ${filtro(3)}`;
    const esperado = semOrdem(noSqlite(sql));
    if (esperado.length) comLinhas++;
    assert.deepEqual(semOrdem(noMotor(sql)), esperado, sql);
  }
  // Se quase tudo voltasse vazio, o teste não provaria nada.
  assert.ok(comLinhas > 150, `só ${comLinhas} consultas devolveram linhas`);
});
