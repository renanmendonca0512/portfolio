// Importa um arquivo, derruba o processo duas vezes no meio, retoma e confere se o banco
// ficou igual ao esperado. Usa uma pasta temporária; não toca no banco do projeto.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirBanco } from '../src/banco.js';
import { comparar } from '../src/conferencia.js';
import { gerarCsv } from '../src/exemplo.js';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const pasta = await mkdtemp(join(tmpdir(), 'esteira-'));
const csv = join(pasta, 'contratos.csv');
const pastaDoBanco = join(pasta, 'banco');

try {
  const { texto, esperado } = gerarCsv({ linhas: 20_000 });
  await writeFile(csv, texto);
  console.log(`Arquivo com ${esperado.linhas} linhas: ${esperado.rejeitadas} com defeito e ${esperado.atualizacoes} repetindo um contrato.\n`);

  for (const derrubarEm of [15, 25, null]) {
    console.log(derrubarEm ? `Importando, para derrubar no ${derrubarEm}º lote...` : 'Importando até o fim...');
    const gravados = await importar(derrubarEm);
    console.log(derrubarEm ? `  processo derrubado depois de gravar ${gravados} lotes.` : `  mais ${gravados} lotes gravados.`);
  }

  const banco = await abrirBanco({ pasta: pastaDoBanco });
  const diferencas = await comparar(banco, esperado);
  await banco.fechar();
  console.log(`\nEsperado: ${esperado.contratos.size} contratos e ${esperado.rejeitadas} linhas rejeitadas.`);
  if (diferencas.length) {
    console.log(`NÃO confere:\n  ${diferencas.slice(0, 10).join('\n  ')}`);
    process.exitCode = 1;
  } else {
    console.log('Confere, valor por valor. Nada se perdeu e nada duplicou.');
  }
} finally {
  // No Windows, a pasta pode ficar presa por um instante depois que o processo termina.
  await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}

function importar(derrubarEm) {
  return new Promise((pronto, falhou) => {
    const { DATABASE_URL, ...ambiente } = process.env;
    const processo = spawn(process.execPath, [CLI, 'importar', csv, '--lote', '250', '--prazo', '5'], {
      env: { ...ambiente, PASTA_DO_BANCO: pastaDoBanco },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let gravados = 0;
    processo.stdout.setEncoding('utf8');
    processo.stdout.on('data', (texto) => {
      gravados += texto.match(/gravado/g)?.length ?? 0;
      // SIGKILL não dá ao processo a chance de terminar o que está fazendo.
      if (derrubarEm && gravados >= derrubarEm) processo.kill('SIGKILL');
    });
    processo.on('error', falhou);
    processo.on('close', (codigo, sinal) => {
      if (derrubarEm ? sinal === 'SIGKILL' : codigo === 0) pronto(gravados);
      else falhou(new Error(`A importação terminou de um jeito inesperado (${codigo ?? sinal}).`));
    });
  });
}
