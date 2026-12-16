import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { abrirBanco } from '../src/banco.js';
import { comparar } from '../src/conferencia.js';
import { gerarCsv } from '../src/exemplo.js';
import { esvaziar, soComServidor, url } from './apoio.js';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));

// A disputa de verdade: processos separados, cada um com as próprias conexões, no mesmo arquivo.
test('quatro processos importam juntos, um é derrubado, e nada se perde nem duplica', soComServidor, async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'esteira-disputa-'));
  try {
    const { texto, esperado } = gerarCsv({ linhas: 20_000 });
    const csv = join(pasta, 'contratos.csv');
    await writeFile(csv, texto);
    await esvaziar(); // até as tabelas são criadas na disputa

    const processos = await Promise.all([8, null, null, null].map((derrubarEm) => importar(csv, derrubarEm)));
    const [derrubado, ...outros] = processos;
    assert.equal(derrubado.sinal, 'SIGKILL');
    for (const p of outros) assert.equal(p.codigo, 0, p.erros);

    const gravados = processos.flatMap((p) => p.lotes);
    assert.equal(new Set(gravados).size, gravados.length, 'o mesmo lote foi gravado por dois processos');
    assert.ok(outros.filter((p) => p.lotes.length).length >= 2, 'só um processo trabalhou: não houve disputa');

    const banco = await abrirBanco({ url });
    assert.deepEqual(await comparar(banco, esperado), []);
    await banco.fechar();
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

function importar(csv, derrubarEm) {
  return new Promise((pronto, falhou) => {
    const processo = spawn(process.execPath, [CLI, 'importar', csv, '--lote', '100', '--prazo', '5'], {
      env: { ...process.env, DATABASE_URL: url },
    });
    let saida = '', erros = '';
    const lotes = () => [...saida.matchAll(/lote (\d+) gravado/g)].map((m) => m[1]);
    processo.stdout.setEncoding('utf8').on('data', (texto) => {
      saida += texto;
      if (derrubarEm && lotes().length >= derrubarEm) processo.kill('SIGKILL');
    });
    processo.stderr.setEncoding('utf8').on('data', (texto) => { erros += texto; });
    processo.on('error', falhou);
    processo.on('close', (codigo, sinal) => pronto({ codigo, sinal, erros, lotes: lotes() }));
  });
}
