import { conferirCpf, conferirData, conferirFormula, conferirTelefone, conferirTexto, cpfValido, ehFormula } from './campos.js';

// `corrige: false` é o que nenhum programa pode adivinhar: aparece na lista e não é alterado.
// `aceita` diz se a regra já vem marcada. As que removem algo ou arriscam um palpite, não vêm.
export const REGRAS = [
  { id: 'espacos', nome: 'Espaços sobrando', corrige: true, aceita: true, explica: 'Espaço no começo, no fim ou repetido. Faz "Ana " e "Ana" parecerem pessoas diferentes num filtro.' },
  { id: 'cpf-formato', nome: 'CPF fora do padrão', corrige: true, aceita: true, explica: 'O número é válido e ganha pontos e traço. Se o Excel apagou o zero do começo, ele volta.' },
  { id: 'telefone-formato', nome: 'Telefone fora do padrão', corrige: true, aceita: true, explica: 'Fica no formato (11) 91234-5678. Sai o +55, e celular antigo ganha o 9.' },
  { id: 'data-formato', nome: 'Data fora do padrão', corrige: true, aceita: true, explica: 'Fica no formato dia/mês/ano, com quatro números no ano.' },
  { id: 'data-trocada', nome: 'Dia e mês trocados', corrige: true, aceita: true, explica: 'Datas como 03/25/2026, em que o mês passa de 12. Só há uma leitura possível.' },
  { id: 'data-futura', nome: 'Talvez dia e mês trocados', corrige: true, aceita: false, explica: 'A data cai no futuro, e trocada cairia no passado. É um palpite: num campo de vencimento, o futuro é normal.' },
  { id: 'formula', nome: 'Texto que vira fórmula', corrige: true, aceita: true, explica: 'Ganha um apóstrofo na frente, para o Excel mostrar o texto em vez de executar.' },
  { id: 'linha-repetida', nome: 'Linha repetida', corrige: true, aceita: false, explica: 'Igual a uma linha de cima em todas as colunas, sem contar espaços, maiúsculas e formato. Aceitar remove a de baixo.' },
  { id: 'cpf-repetido', nome: 'CPF em mais de uma linha', corrige: false, explica: 'O mesmo CPF com dados diferentes. Pode ser cadastro duplicado ou duas compras da mesma pessoa.' },
  { id: 'cpf-invalido', nome: 'CPF inválido', corrige: false, explica: 'Há um número errado, e não dá para saber qual.' },
  { id: 'telefone-invalido', nome: 'Telefone inválido', corrige: false, explica: 'Falta ou sobra número, ou o DDD não existe.' },
  { id: 'data-impossivel', nome: 'Data impossível', corrige: false, explica: 'O dia não existe, como 31 de abril, ou o texto não é uma data.' },
  { id: 'campos', nome: 'Linha com colunas a mais ou a menos', corrige: false, explica: 'Costuma ser um separador digitado no meio do texto. Os dados podem estar uma coluna para o lado.' },
];

export const TIPOS = { texto: 'Texto', cpf: 'CPF', telefone: 'Telefone', data: 'Data' };
const CONFERENCIAS = { texto: conferirTexto, cpf: conferirCpf, telefone: conferirTelefone, data: conferirData };

// Palpite do tipo de cada coluna, que a pessoa pode trocar na tela.
export function descobrirTipos({ cabecalho, linhas }, hoje) {
  return cabecalho.map((titulo, c) => {
    const amostra = linhas.slice(0, 500).map((l) => (l[c] ?? '').trim()).filter(Boolean);
    const parte = (teste) => (amostra.length ? amostra.filter(teste).length / amostra.length : 0);
    const nome = titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (/\bcpf\b/.test(nome) || parte((v) => cpfValido(v.replace(/[.\-]/g, ''))) > 0.6) return 'cpf';
    // "Telefone" no título não basta: a coluna pode trazer "fixo" ou "celular".
    if (/tel|fone|celular|whats/.test(nome) && parte((v) => v.replace(/\D/g, '').length >= 8) > 0.5) return 'telefone';
    if (parte((v) => /^\(\d\d\) ?\d{4,5}-?\d{4}$/.test(v)) > 0.6) return 'telefone';
    if (parte((v) => /\d[/\-.]\d/.test(v) && conferirData(v, hoje).valor) > 0.6) return 'data';
    return 'texto';
  });
}

export function conferir({ cabecalho, linhas }, tipos, hoje) {
  const achados = [];
  const anotar = (achado) => achados.push({ id: achados.length, ...achado });
  const formaUnica = [];
  let ambiguas = 0;

  // Fórmula é procurada em toda parte: no título, em coluna de qualquer tipo e em linha torta.
  const acharFormulas = (campos, linha) => campos.forEach((antes, coluna) => {
    if (!ehFormula(antes)) return;
    const { valor, ...achado } = conferirFormula(antes);
    anotar({ linha, coluna, antes, ...achado });
  });
  acharFormulas(cabecalho, CABECALHO);

  linhas.forEach((campos, linha) => {
    const vazia = campos.every((campo) => campo.trim() === '');
    if (vazia) return;
    if (campos.length !== cabecalho.length) {
      anotar({ regra: 'campos', linha, coluna: null, antes: campos.join(' | '), motivo: `Tem ${campos.length} colunas, e o cabeçalho tem ${cabecalho.length}.` });
      acharFormulas(campos, linha);
      return; // com os dados fora do lugar, conferir cada coluna só daria alarme falso
    }
    const valores = campos.map((antes, coluna) => {
      if (antes.trim() === '') return '';
      const { valor, ambigua, ...achado } = ehFormula(antes) ? conferirFormula(antes) : CONFERENCIAS[tipos[coluna]](antes, hoje);
      if (ambigua) ambiguas++;
      if (achado.regra) anotar({ linha, coluna, antes, ...achado });
      return (valor ?? antes.trim()).toLowerCase();
    });
    formaUnica.push({ linha, valores });
  });

  acharRepetidas(formaUnica, tipos.indexOf('cpf'), cabecalho, anotar);
  return { achados, ambiguas };
}

function acharRepetidas(formaUnica, colunaCpf, cabecalho, anotar) {
  const vistas = new Map(), cpfs = new Map();
  for (const { linha, valores } of formaUnica) {
    const chave = JSON.stringify(valores);
    if (vistas.has(chave)) {
      anotar({ regra: 'linha-repetida', linha, coluna: null, antes: valores.filter(Boolean).slice(0, 3).join(' | '), motivo: `Igual à linha ${naPlanilha(vistas.get(chave))}.` });
      continue;
    }
    vistas.set(chave, linha);
    const cpf = colunaCpf === -1 ? '' : valores[colunaCpf];
    if (!cpfValido(cpf)) continue;
    if (cpfs.has(cpf)) {
      const primeira = cpfs.get(cpf);
      const mudam = cabecalho.filter((_, c) => valores[c] !== primeira.valores[c]);
      anotar({ regra: 'cpf-repetido', linha, coluna: colunaCpf, antes: cpf, motivo: `Já está na linha ${naPlanilha(primeira.linha)}. Muda: ${mudam.join(', ')}.` });
    } else {
      cpfs.set(cpf, { linha, valores });
    }
  }
}

// O número que a pessoa vê no Excel: começa em 1 e conta o cabeçalho.
// Por isso o cabeçalho, aqui, é a linha -1.
const CABECALHO = -1;
export const naPlanilha = (linha) => linha + 2;

const corrige = Object.fromEntries(REGRAS.map((r) => [r.id, r.corrige]));
export const temCorrecao = (achado) => corrige[achado.regra];

export const linhasRemovidas = (achados, aceitos) =>
  new Set(achados.filter((a) => a.regra === 'linha-repetida' && aceitos.has(a.id)).map((a) => a.linha));

// Devolve linhas novas. As originais não são tocadas.
export function aplicar(linhas, achados, aceitos) {
  const novas = linhas.map((campos) => [...campos]);
  const removidas = linhasRemovidas(achados, aceitos);
  for (const achado of achados) {
    if (achado.linha !== CABECALHO && aceitos.has(achado.id) && achado.depois !== undefined) novas[achado.linha][achado.coluna] = achado.depois;
  }
  return novas.filter((_, i) => !removidas.has(i));
}

export function aplicarNoCabecalho(cabecalho, achados, aceitos) {
  const novo = [...cabecalho];
  for (const a of achados) if (a.linha === CABECALHO && aceitos.has(a.id)) novo[a.coluna] = a.depois;
  return novo;
}

export function relatorio(cabecalho, achados, aceitos) {
  const nomes = Object.fromEntries(REGRAS.map((r) => [r.id, r.nome]));
  const removidas = linhasRemovidas(achados, aceitos);
  const situacao = (a) => {
    if (removidas.has(a.linha)) return 'linha removida';
    if (!temCorrecao(a)) return 'para revisar';
    return aceitos.has(a.id) ? 'corrigido' : 'recusado, ficou como estava';
  };
  // O relatório repete o que havia no arquivo, então também precisa se proteger de fórmula.
  const seguro = (texto) => (/^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto);
  const linhas = [...achados].sort((a, b) => a.linha - b.linha || (a.coluna ?? -1) - (b.coluna ?? -1)).map((a) => [
    String(naPlanilha(a.linha)), a.coluna === null ? '' : cabecalho[a.coluna] ?? `Coluna ${a.coluna + 1}`, nomes[a.regra], a.antes, a.depois ?? '', a.motivo, situacao(a),
  ].map(seguro));
  return { cabecalho: ['Linha no original', 'Coluna', 'Problema', 'Estava', 'Correção', 'Motivo', 'Situação'], linhas };
}
