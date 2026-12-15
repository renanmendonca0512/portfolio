// CSV fictício com os defeitos que aparecem em planilha de verdade. Devolve também o
// resultado esperado, calculado aqui sem usar nada da importação.

const NOMES = ['Ana', 'Bruno', 'Célia', 'Davi', 'Érica', 'Fábio', 'Graça', 'Hélio', 'Íris', 'João'];
const SOBRENOMES = ['Araújo', 'Brandão', 'Conceição', 'Damião', 'Estêvão', "D'Ávila", 'Magalhães', 'Simões'];
const SEGMENTOS = { imovel: 'Imóvel', auto: 'Auto', servicos: 'Serviços' };
const SITUACOES = ['ativa', 'contemplada', 'cancelada', 'quitada'];
const DEFEITOS = [
  (l) => { l.contrato = '12'; },
  (l) => { l.cliente = ' '; },
  (l) => { l.credito = '150000.00'; },
  (l) => { l.data_venda = '31/02/2025'; },
  (l) => { l.segmento = 'barco'; },
  (l) => { l.atualizado_em = '01/01/2020'; },
];

export function gerarCsv({ linhas = 20_000, semente = 11 } = {}) {
  const sorteio = criarSorteio(semente);
  const inteiro = (de, ate) => de + Math.floor(sorteio() * (ate - de + 1));
  const um = (lista) => lista[inteiro(0, lista.length - 1)];
  const esperados = new Map();
  const partes = ['﻿contrato;cliente;segmento;credito;data_venda;situacao;atualizado_em;observacao\r\n'];
  let linhaNoArquivo = 2, rejeitadas = 0, atualizacoes = 0;

  for (let i = 0; i < linhas; i++) {
    const repetido = i > 10 && sorteio() < 0.12;
    const contrato = String(700_000 + (repetido ? inteiro(0, i - 1) : i));
    const segmento = um(Object.keys(SEGMENTOS));
    const centavos = inteiro(2_000_000, 60_000_000);
    const venda = dia(inteiro(0, 500));
    const atualizado = dia(inteiro(501, 700));
    const situacao = um(SITUACOES);
    const nome = `${um(NOMES)} ${um(SOBRENOMES)}`;
    const linha = {
      contrato,
      cliente: nome,
      segmento: SEGMENTOS[segmento],
      credito: emReais(centavos),
      data_venda: brasileira(venda),
      situacao,
      atualizado_em: brasileira(atualizado),
      // Aspas, separador e quebra de linha dentro do campo.
      observacao: sorteio() < 0.05 ? '"pediu ""retorno""; ligar\r\ndepois das 18h"' : '',
    };

    if (sorteio() < 0.02) {
      um(DEFEITOS)(linha);
      rejeitadas++;
    } else {
      const atual = esperados.get(contrato);
      if (atual) atualizacoes++;
      // As linhas vêm em ordem, então no empate a mais nova é a última.
      if (!atual || atualizado >= atual.atualizado_em) {
        esperados.set(contrato, {
          contrato, cliente: nome, segmento, credito: (centavos / 100).toFixed(2),
          data_venda: venda, situacao, atualizado_em: atualizado, linha: linhaNoArquivo,
        });
      }
    }
    partes.push(`${Object.values(linha).join(';')}\r\n`);
    linhaNoArquivo += linha.observacao ? 2 : 1;
  }
  return { texto: partes.join(''), esperado: { contratos: esperados, rejeitadas, linhas, atualizacoes } };
}

const dia = (n) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(0, 10);
const brasileira = (iso) => iso.split('-').reverse().join('/');
const emReais = (centavos) => {
  const reais = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${reais},${String(centavos % 100).padStart(2, '0')}`;
};

// mulberry32: gerador pequeno e repetível. Não serve para segurança.
function criarSorteio(semente) {
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
