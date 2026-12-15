// Cada conferência recebe o texto de uma célula e devolve:
//   { valor }                          está certo
//   { regra, depois, motivo }          tem correção
//   { regra, motivo }                  está errado, e só uma pessoa pode resolver
// `valor` é o conteúdo em forma única, para comparar linhas. Só existe se o valor for válido.

const limpar = (texto) => texto.replace(/\s+/g, ' ').trim();

// Começar com = ou @ basta. Com + ou -, pode ser só um número (-5), um telefone (+55 11...) ou
// um item de lista (- ligar). Nesses, só é fórmula se chamar função ou apontar para célula.
export function ehFormula(texto) {
  if (!/^\s*[=@+-]/.test(texto)) return false; // quase toda célula para aqui
  const limpo = texto.trim();
  if (/^[=@]|^[+-][^\d\s.,]/.test(limpo)) return true;
  return /^[+-]/.test(limpo) && /[\p{L}\d]\(|!\s*\$?[A-Z]{1,3}\$?\d|[+\-*/^&]\s*\$?[A-Z]{1,3}\$?\d/iu.test(limpo);
}

export const conferirFormula = (texto) => ({
  regra: 'formula', depois: `'${texto.trim()}`, motivo: 'O Excel executaria este texto como fórmula ao abrir o arquivo.', valor: limpar(texto),
});

export function conferirTexto(texto) {
  if (ehFormula(texto)) return conferirFormula(texto);
  const limpo = limpar(texto);
  // Espaço dentro do texto pode ser quebra de linha de propósito. Só as pontas e os repetidos saem.
  const depois = texto.replace(/[ \t ]+/g, ' ').trim();
  return depois === texto ? { valor: limpo } : { regra: 'espacos', depois, motivo: 'Espaço sobrando.', valor: limpo };
}

// ——— CPF

export function cpfValido(digitos) {
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1+$/.test(digitos)) return false;
  const verificador = (quantos) => {
    let soma = 0;
    for (let i = 0; i < quantos; i++) soma += Number(digitos[i]) * (quantos + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return verificador(9) === Number(digitos[9]) && verificador(10) === Number(digitos[10]);
}

export function conferirCpf(texto) {
  const digitos = texto.replace(/[\s.\-/]/g, '');
  const errado = (motivo) => ({ regra: 'cpf-invalido', motivo });
  if (/\D/.test(digitos)) return errado('Tem letra ou símbolo no meio dos números.');
  if (digitos.length === 14) return errado('Tem 14 números. Deve ser um CNPJ.');
  if (digitos.length > 11 || digitos.length < 9) return errado(`Tem ${digitos.length} números, e não 11.`);
  const completo = digitos.padStart(11, '0');
  if (!cpfValido(completo)) {
    return errado(digitos.length < 11 ? `Tem ${digitos.length} números, e não 11.` : 'Os dois últimos números não batem com os outros.');
  }
  const depois = completo.replace(/(...)(...)(...)(..)/, '$1.$2.$3-$4');
  if (depois === texto) return { valor: completo };
  const motivo = digitos.length < 11 ? 'O Excel apagou o zero do começo. Com ele, o CPF é válido.' : 'CPF válido, fora do padrão.';
  return { regra: 'cpf-formato', depois, motivo, valor: completo };
}

// ——— telefone

const DDDS = new Set(('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 '
  + '61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99').split(' '));

export function conferirTelefone(texto) {
  const limpo = texto.trim();
  const errado = (motivo) => ({ regra: 'telefone-invalido', motivo });
  if (/^\+(?!55)/.test(limpo)) return { valor: limpo.replace(/\D/g, '') }; // de outro país
  if (/[^\d\s().+\-]/.test(limpo)) return errado('Tem letra ou símbolo, ou mais de um número na mesma célula.');
  let digitos = limpo.replace(/\D/g, '');
  // 55 também é o DDD de Santa Maria (RS). Só é código do país se sobrar número.
  if (digitos.length >= 12 && digitos.startsWith('55')) digitos = digitos.slice(2);
  if (digitos.length >= 11 && digitos.startsWith('0')) digitos = digitos.slice(1);

  if (digitos.length === 8 || digitos.length === 9) return errado('Falta o DDD.');
  if (digitos.length !== 10 && digitos.length !== 11) return errado(`Tem ${digitos.length} números. Com DDD, são 10 ou 11.`);
  const ddd = digitos.slice(0, 2);
  let numero = digitos.slice(2);
  if (!DDDS.has(ddd)) return errado(`O DDD ${ddd} não existe.`);
  if (/^(\d)\1+$/.test(numero)) return errado('É um número repetido, usado para preencher o campo.');
  if (numero.length === 9 && numero[0] !== '9') return errado('Celular de 9 números tem de começar com 9.');
  if (numero.length === 8 && /[01]/.test(numero[0])) return errado(`Nenhum telefone começa com ${numero[0]}.`);
  const semNono = numero.length === 8 && /[6-9]/.test(numero[0]);
  if (semNono) numero = `9${numero}`;

  const depois = `(${ddd}) ${numero.slice(0, -4)}-${numero.slice(-4)}`;
  if (depois === texto) return { valor: ddd + numero };
  return { regra: 'telefone-formato', depois, motivo: semNono ? 'Celular antigo, sem o 9 na frente.' : 'Telefone certo, fora do padrão.', valor: ddd + numero };
}

// ——— data

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const bissexto = (ano) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
const diasNoMes = (ano, mes) => (mes === 2 ? (bissexto(ano) ? 29 : 28) : [4, 6, 9, 11].includes(mes) ? 30 : 31);
const existe = (ano, mes, dia) => mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasNoMes(ano, mes);
const dois = (n) => String(n).padStart(2, '0');
const iso = (ano, mes, dia) => `${ano}-${dois(mes)}-${dois(dia)}`;
const escrever = (ano, mes, dia) => `${dois(dia)}/${dois(mes)}/${ano}`;

const BRASILEIRA = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})((?:[T ]| às )\d{1,2}:\d{2}.*)?$/;
const INTERNACIONAL = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})([T ]\d{1,2}:\d{2}.*)?$/;

// `hoje` (aaaa-mm-dd) vem de fora para o resultado não depender do dia em que o teste roda.
export function conferirData(texto, hoje) {
  const limpo = texto.trim();
  const errado = (motivo) => ({ regra: 'data-impossivel', motivo });
  if (/^[2-7]\d{4}$/.test(limpo)) {
    const d = new Date(Date.UTC(1899, 11, 30 + Number(limpo)));
    const partes = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
    return { regra: 'data-formato', depois: escrever(...partes), motivo: 'É o número que o Excel usa por dentro para guardar a data.', valor: iso(...partes) };
  }
  let ano, mes, dia, hora, curto = false;
  const internacional = INTERNACIONAL.exec(limpo);
  if (internacional) {
    [ano, mes, dia] = internacional.slice(1, 4).map(Number);
    hora = internacional[4];
  } else {
    const brasileira = BRASILEIRA.exec(limpo);
    if (!brasileira) return errado('Não parece uma data.');
    [dia, mes, ano] = brasileira.slice(1, 4).map(Number);
    hora = brasileira[4];
    curto = brasileira[3].length === 2;
    // 26 é 2026 e 85 é 1985. Até dez anos à frente de hoje conta como deste século.
    if (curto) ano += ano <= (Number(hoje.slice(0, 4)) % 100) + 10 ? 2000 : 1900;
  }
  const resto = hora ? ` ${hora.trim().replace(/^T/, '')}` : '';
  if (ano < 1900 || ano > 2100) return errado(`O ano ${ano} deve ter erro de digitação.`);

  if (!existe(ano, mes, dia)) {
    if (!internacional && mes > 12 && existe(ano, dia, mes)) {
      return {
        regra: 'data-trocada', depois: escrever(ano, dia, mes) + resto, valor: iso(ano, dia, mes),
        motivo: `Não existe mês ${mes}. O dia e o mês estão trocados.`,
      };
    }
    if (mes < 1 || mes > 12) return errado(`Não existe mês ${mes}.`);
    return errado(dia < 1 ? 'Não existe dia 0.' : `${MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)} de ${ano} tem ${diasNoMes(ano, mes)} dias.`);
  }
  const valor = iso(ano, mes, dia);
  if (!internacional && valor > hoje && dia !== mes && existe(ano, dia, mes) && iso(ano, dia, mes) <= hoje) {
    return {
      regra: 'data-futura', depois: escrever(ano, dia, mes) + resto, valor,
      motivo: 'A data está no futuro. Com o dia e o mês trocados, não estaria.',
    };
  }
  const depois = escrever(ano, mes, dia) + resto;
  if (depois === texto) return { valor, ambigua: dia <= 12 && dia !== mes };
  return { regra: 'data-formato', depois, motivo: curto ? 'Ano com dois números.' : 'Data certa, fora do padrão.', valor, ambigua: !internacional && dia <= 12 && dia !== mes };
}
