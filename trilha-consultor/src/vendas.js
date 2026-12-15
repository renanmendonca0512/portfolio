import { hoje, lerData, somarDias } from './datas.js';
import { ErroDeRegra } from './erro.js';

const MAXIMO_DE_AVISOS = 20;

export const resumoDasVendas = (db) => ({
  cobertura: db.um('select desde, ate from cobertura'),
  total: db.um('select count(*) as n from vendas').n,
});

// Uma linha por venda, com o e-mail de quem vendeu e a data.
//
// O arquivo é a verdade sobre o período informado: o que havia nesses dias é trocado. Assim,
// importar duas vezes não duplica, e corrigir é só importar de novo. Com uma linha errada, nada entra.
export function importarVendas(db, { texto, desde: de, ate: a } = {}, agora = new Date()) {
  const desde = typeof de === 'string' ? lerData(de) : null;
  const ate = typeof a === 'string' ? lerData(a) : null;
  if (!desde || !ate || desde > ate) throw new ErroDeRegra('Informe o período que o arquivo cobre.');
  // Um dia que não chegou apareceria como dia sem vendas.
  if (ate >= hoje(agora)) throw new ErroDeRegra('O período precisa terminar até ontem.');
  if (typeof texto !== 'string' || !texto.trim()) throw new ErroDeRegra('O arquivo está vazio.');

  const [titulos, ...linhas] = separar(texto.replace(/^﻿/, ''));
  const coluna = (nome) => titulos.findIndex((t) => t.trim().toLowerCase() === nome);
  const [email, data] = [coluna('email'), coluna('data')];
  if (email < 0 || data < 0) throw new ErroDeRegra('A primeira linha precisa ter as colunas "email" e "data".');

  return db.transacao(() => {
    const ids = new Map(db.todos("select id, email from usuarios where perfil = 'consultor'").map((u) => [u.email, u.id]));
    const avisos = [];
    const vendas = linhas.flatMap((campos, i) => {
      if (campos.every((c) => !c.trim())) return [];
      const quem = (campos[email] ?? '').trim().toLowerCase();
      const dia = lerData(campos[data] ?? '');
      const problema = !ids.has(quem) ? `"${quem}" não é o e-mail de um consultor`
        : !dia ? `"${campos[data] ?? ''}" não é uma data`
          : dia < desde || dia > ate ? `${campos[data].trim()} está fora do período informado` : null;
      if (problema) avisos.push(`Linha ${i + 2}: ${problema}.`);
      return [[ids.get(quem), dia]];
    });
    if (avisos.length) {
      const resto = avisos.length - MAXIMO_DE_AVISOS;
      throw new ErroDeRegra(['Nada foi importado. Corrija e envie de novo.', ...avisos.slice(0, MAXIMO_DE_AVISOS), resto > 0 && `E mais ${resto}.`].filter(Boolean).join('\n'));
    }

    const antes = db.um('select desde, ate from cobertura');
    // Dias sem informação entre dois períodos seriam lidos como dias sem vendas.
    if (antes && (desde > somarDias(antes.ate, 1) || ate < somarDias(antes.desde, -1))) {
      throw new ErroDeRegra(`Há um intervalo sem dados entre este período e o que já existe (${antes.desde} a ${antes.ate}).`);
    }
    db.gravar('delete from vendas where vendida_em between ? and ?', desde, ate);
    for (const [quem, dia] of vendas) db.gravar('insert into vendas (usuario_id, vendida_em) values (?, ?)', quem, dia);
    const periodo = antes ? [desde < antes.desde ? desde : antes.desde, ate > antes.ate ? ate : antes.ate] : [desde, ate];
    db.gravar('insert or replace into cobertura (unica, desde, ate) values (1, ?, ?)', ...periodo);
    return { importadas: vendas.length };
  });
}

// CSV com ; , ou tabulação, e aspas. O separador é o que mais aparece na primeira linha.
function separar(texto) {
  const primeira = texto.slice(0, texto.search(/\r?\n|$/));
  const [separador] = [';', ',', '\t'].sort((a, b) => primeira.split(b).length - primeira.split(a).length);
  const linhas = [[]];
  let campo = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') campo += texto[++i];
      else aspas = false;
    } else if (c === '"' && !campo) aspas = true;
    else if (c === separador || c === '\n') {
      linhas.at(-1).push(campo.replace(/\r$/, ''));
      campo = '';
      if (c === '\n') linhas.push([]);
    } else campo += c;
  }
  if (aspas) throw new ErroDeRegra('O arquivo tem aspas abertas que não fecham.');
  linhas.at(-1).push(campo.replace(/\r$/, ''));
  return linhas;
}
