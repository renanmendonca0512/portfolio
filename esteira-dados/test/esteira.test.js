import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { abrirBanco } from '../src/banco.js';
import { comparar } from '../src/conferencia.js';
import { dividir, importar, listarRejeitadas, trabalhar } from '../src/esteira.js';
import { gerarCsv } from '../src/exemplo.js';

const CABECALHO = 'contrato;cliente;segmento;credito;data_venda;situacao;atualizado_em\n';
let banco, pasta, quantos = 0;

before(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'esteira-teste-'));
  banco = await abrirBanco();
}, { timeout: 180_000 });
after(async () => {
  await banco.fechar();
  await rm(pasta, { recursive: true, force: true });
});
beforeEach(() => banco.executar('truncate arquivos, lotes, contratos, rejeitadas'));

async function salvar(texto) {
  const caminho = join(pasta, `${++quantos}.csv`);
  await writeFile(caminho, texto);
  return caminho;
}
const linha = (contrato, cliente, atualizado) => `${contrato};${cliente};auto;50.000,00;01/01/2025;ativa;${atualizado}\n`;
const clientes = async () => Object.fromEntries((await banco.consultar('select contrato, cliente from contratos')).map((c) => [c.contrato, c.cliente]));
const rapido = { espera: 0.01, trabalhadores: 3 };

test('importa e chega exatamente ao resultado esperado', async () => {
  const { texto, esperado } = gerarCsv({ linhas: 3_000 });
  const r = await importar(banco, await salvar(texto), { ...rapido, tamanhoDoLote: 130 });
  assert.deepEqual(await comparar(banco, esperado), []);
  assert.equal(r.situacao, 'concluido');
  assert.equal(r.lotes, Math.ceil(3_000 / 130));
});

test('o mesmo conteúdo, mesmo com outro nome, não entra de novo', async () => {
  const { texto, esperado } = gerarCsv({ linhas: 200 });
  await importar(banco, await salvar(texto), rapido);
  const segunda = await importar(banco, await salvar(texto), rapido);
  assert.equal(segunda.ja_importado, true);
  assert.deepEqual(await comparar(banco, esperado), []);
});

test('vale a atualização mais recente, não o último arquivo a chegar', async () => {
  await importar(banco, await salvar(CABECALHO + linha(700001, 'Novo', '10/05/2025')), rapido);
  await importar(banco, await salvar(CABECALHO + linha(700001, 'Velho', '09/05/2025') + linha(700002, 'Outro', '01/02/2025')), rapido);
  assert.deepEqual(await clientes(), { 700001: 'Novo', 700002: 'Outro' });
  // Mesma data: vale o arquivo mais novo.
  await importar(banco, await salvar(CABECALHO + linha(700001, 'Corrigido', '10/05/2025')), rapido);
  assert.equal((await clientes())[700001], 'Corrigido');
});

test('a ordem em que os lotes terminam não muda o resultado', async () => {
  const caminho = await salvar(CABECALHO + linha(700001, 'Primeiro', '10/05/2025') + linha(700001, 'Segundo', '10/05/2025') + linha(700001, 'Antigo', '01/05/2025'));
  const { id } = await dividir(banco, caminho, { tamanhoDoLote: 1 });
  // Faz o primeiro lote ser o último a entrar.
  await banco.consultar("update lotes set livre_em = clock_timestamp() + interval '400 milliseconds' where numero = 1");
  const ordem = [];
  await trabalhar(banco, id, { ...rapido, aoAvancar: (n) => ordem.push(n) });
  assert.deepEqual(ordem, [2, 3, 1]);
  assert.deepEqual(await clientes(), { 700001: 'Segundo' });
});

test('queda durante a divisão: retoma sem repetir lote', async () => {
  const { texto, esperado } = gerarCsv({ linhas: 1_000 });
  const caminho = await salvar(texto);
  const cai = { ...banco, consultar: falharNa(banco.consultar, (sql) => sql.includes('into lotes'), 4) };
  await assert.rejects(dividir(cai, caminho, { tamanhoDoLote: 100 }), /queda/);
  // Volta pedindo outro tamanho de lote. Tem de valer o da primeira vez.
  const r = await importar(banco, caminho, { ...rapido, tamanhoDoLote: 333 });
  assert.equal(r.lotes, 10);
  assert.deepEqual(await comparar(banco, esperado), []);
});

test('queda com lotes reservados: outro assume quando o prazo vence', async () => {
  const { texto, esperado } = gerarCsv({ linhas: 600 });
  const caminho = await salvar(texto);
  const { id } = await dividir(banco, caminho, { tamanhoDoLote: 100 });
  // Quem reservou estes dois "morreu" sem avisar.
  await banco.consultar(`update lotes set situacao = 'reservado', reserva = gen_random_uuid(), tentativas = 1,
    livre_em = clock_timestamp() + interval '500 milliseconds' where arquivo_id = $1 and numero <= 2`, [id]);
  await importar(banco, caminho, rapido);
  assert.deepEqual(await comparar(banco, esperado), []);
});

test('erro no meio da gravação desfaz o lote inteiro e tenta de novo', async () => {
  const { texto, esperado } = gerarCsv({ linhas: 500 });
  let falhas = 0;
  const instavel = {
    ...banco,
    // Falha depois de gravar os contratos, com a transação ainda aberta.
    transacao: (fazer) => banco.transacao(async (consultar) => {
      const resultado = await fazer(consultar);
      if (++falhas % 3 === 1) throw new Error('queda simulada');
      return resultado;
    }),
  };
  const r = await importar(instavel, await salvar(texto), { ...rapido, tamanhoDoLote: 50 });
  assert.equal(r.situacao, 'concluido');
  assert.ok(falhas > 10);
  assert.deepEqual(await comparar(banco, esperado), []);
});

test('lote que nunca passa é separado, e os outros seguem', async () => {
  const caminho = await salvar(CABECALHO + linha(700001, 'Ana', '10/05/2025') + linha(700002, 'Bruno', '10/05/2025'));
  const quebrado = {
    ...banco,
    transacao: (fazer) => banco.transacao((consultar) => fazer((sql, valores) => {
      if (JSON.stringify(valores).includes('Bruno')) throw new Error('disco cheio');
      return consultar(sql, valores);
    })),
  };
  const r = await importar(quebrado, caminho, { ...rapido, tamanhoDoLote: 1, maximoDeTentativas: 3 });
  assert.equal(r.situacao, 'com_falha');
  assert.equal(r.erro, 'disco cheio');
  assert.deepEqual(await clientes(), { 700001: 'Ana' });
  // Resolvido o problema, o mesmo comando termina o que faltou.
  assert.equal((await importar(banco, caminho, rapido)).situacao, 'concluido');
  assert.deepEqual(await clientes(), { 700001: 'Ana', 700002: 'Bruno' });
});

test('quem perdeu a reserva não grava por cima', async () => {
  const caminho = await salvar(CABECALHO + linha(700001, 'Ana', '10/05/2025'));
  const { id } = await dividir(banco, caminho);
  const avancos = [];
  // Entre reservar e gravar, outro trabalhador assume e termina o lote.
  const lento = {
    ...banco,
    transacao: async (fazer) => {
      await banco.consultar("update lotes set situacao = 'pendente', reserva = null, livre_em = now()");
      await trabalhar(banco, id, { aoAvancar: () => avancos.push('outro') });
      return banco.transacao(fazer);
    },
  };
  await trabalhar(lento, id, { aoAvancar: () => avancos.push('lento') });
  assert.deepEqual(avancos, ['outro']);
});

test('linha com defeito é guardada com o motivo e a posição no arquivo', async () => {
  const caminho = await salvar(`${CABECALHO}${linha(700001, '"Ana\nMaria"', '10/05/2025')}12;X;auto;1,00;01/01/2025;ativa;02/01/2025\n700003;só dois campos\n`);
  const r = await importar(banco, caminho, rapido);
  assert.deepEqual(await listarRejeitadas(banco, r.id), [
    { linha: 4, motivo: 'contrato deve ter de 6 a 12 números', conteudo: ['12', 'X', 'auto', '1,00', '01/01/2025', 'ativa', '02/01/2025'] },
    { linha: 5, motivo: 'tem 2 campos, e o cabeçalho tem 7', conteudo: ['700003', 'só dois campos'] },
  ]);
});

test('texto malicioso ou estranho é só texto', async () => {
  const nome = "'); drop table contratos; --";
  const caminho = await salvar(`${CABECALHO}${linha(700001, `"${nome}"`, '10/05/2025')}${linha(700002, 'a\0b', '10/05/2025')}`);
  await importar(banco, caminho, rapido);
  assert.deepEqual(await clientes(), { 700001: nome, 700002: 'a�b' });
});

test('arquivo errado não deixa rastro no banco', async () => {
  await assert.rejects(importar(banco, await salvar('')), /vazio/);
  await assert.rejects(importar(banco, await salvar('nome;idade\nAna;30\n')), /Faltam colunas/);
  const [{ n }] = await banco.consultar('select count(*)::int as n from arquivos');
  assert.equal(n, 0);
});

function falharNa(consultar, qual, vez) {
  let vistas = 0;
  return (sql, valores) => {
    if (qual(sql) && ++vistas === vez) throw new Error('queda simulada');
    return consultar(sql, valores);
  };
}
