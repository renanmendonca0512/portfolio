import { paraCsv } from './arquivo.js';

// Cadastro inventado, com erros colocados de propósito. Devolve também a versão limpa e a
// lista dos erros, para os testes conferirem se todos foram achados e nenhum a mais.
export const HOJE_DO_EXEMPLO = '2026-06-30';
const CABECALHO = ['Código', 'Nome', 'CPF', 'Telefone', 'Nascimento', 'Data da venda', 'Observação'];
const NOMES = ['Ana', 'Bruno', 'Carla', 'Davi', 'Elisa', 'Fábio', 'Gabriela', 'Hugo', 'Inês', 'João', 'Karen', 'Lucas', 'Marta', 'Nuno', 'Olga', 'Paulo'];
const SOBRENOMES = ['Teste', 'Exemplo', 'Modelo', 'Amostra', 'Ficção', 'Ensaio'];
const [NOME, CPF, TELEFONE, NASCIMENTO, VENDA, OBSERVACAO] = [1, 2, 3, 4, 5, 6];

export function gerarExemplo(semente = 7, quantas = 60) {
  const sorteio = criarSorteio(semente);
  const inteiro = (de, ate) => de + Math.floor(sorteio() * (ate - de + 1));
  const um = (lista) => lista[inteiro(0, lista.length - 1)];
  const dois = (n) => String(n).padStart(2, '0');

  const limpas = Array.from({ length: quantas }, (_, i) => [
    `C${String(i + 1).padStart(3, '0')}`,
    `${um(NOMES)} ${um(SOBRENOMES)}`,
    formatar(cpfDe(`${i % 4 === 0 ? 0 : inteiro(1, 9)}${inteiro(10_000_000, 99_999_999)}`)),
    `(${um(['11', '19', '21', '31', '41', '55'])}) 9${inteiro(6, 9)}000-${String(inteiro(0, 9999)).padStart(4, '0')}`,
    `${dois(inteiro(1, 28))}/${dois(inteiro(1, 12))}/${inteiro(1960, 2004)}`,
    `${dois(inteiro(13, 28))}/${dois(inteiro(1, 6))}/2026`,
    um(['', '', 'Prefere contato à tarde', 'Indicação', 'Já tem uma cota']),
  ]);
  // Para o palpite de data futura: 05/11 ou 11/05? A venda foi em 11 de maio.
  limpas[33][VENDA] = '11/05/2026';

  const sujas = limpas.map((linha) => [...linha]);
  const plantados = [];
  const sujar = (linha, coluna, regra, mudar) => {
    sujas[linha][coluna] = mudar(sujas[linha][coluna]);
    plantados.push({ linha, coluna, regra });
  };
  const numeros = (v) => v.replace(/\D/g, '');
  const partes = (v) => v.split('/');

  sujar(2, NOME, 'espacos', (v) => `${v} `);
  sujar(9, NOME, 'espacos', (v) => v.replace(' ', '  '));
  sujar(4, CPF, 'cpf-formato', (v) => numeros(v).replace(/^0/, ''));
  sujar(8, CPF, 'cpf-formato', (v) => numeros(v).replace(/^0/, ''));
  sujar(13, CPF, 'cpf-formato', numeros);
  sujar(6, CPF, 'cpf-invalido', (v) => v.slice(0, -1) + ((Number(v.at(-1)) + 1) % 10));
  sujar(21, CPF, 'cpf-invalido', (v) => v.slice(0, -3));
  sujar(3, TELEFONE, 'telefone-formato', numeros);
  sujar(11, TELEFONE, 'telefone-formato', (v) => `+55 ${numeros(v)}`);
  sujar(17, TELEFONE, 'telefone-formato', (v) => v.replace(') 9', ') '));
  sujar(26, TELEFONE, 'telefone-formato', (v) => `0${numeros(v)}`);
  sujar(19, TELEFONE, 'telefone-invalido', (v) => v.slice(5));
  sujar(37, TELEFONE, 'telefone-invalido', (v) => v.replace(/^\(\d\d/, '(20'));
  for (const i of [7, 15, 23, 31]) sujar(i, VENDA, 'data-trocada', (v) => [partes(v)[1], partes(v)[0], partes(v)[2]].join('/'));
  sujar(12, VENDA, 'data-formato', (v) => partes(v).reverse().join('-'));
  sujar(28, VENDA, 'data-formato', (v) => String((Date.parse(partes(v).reverse().join('-')) - Date.UTC(1899, 11, 30)) / 86_400_000));
  sujar(24, NASCIMENTO, 'data-formato', (v) => v.replace(/\/19/, '/').replace(/\/20/, '/'));
  sujar(33, VENDA, 'data-futura', () => '05/11/2026');
  sujar(29, VENDA, 'data-impossivel', () => '31/04/2026');
  sujar(41, NASCIMENTO, 'data-impossivel', () => '29/02/1990');
  sujar(35, OBSERVACAO, 'formula', () => '=1+1');
  limpas[35][OBSERVACAO] = "'=1+1";

  // A mesma linha de novo, escrita de outro jeito, e o mesmo CPF num cadastro diferente.
  const repetida = sujas[5].map((v, c) => (c === NOME ? `${v.toUpperCase()} ` : c === TELEFONE ? numeros(v) : v));
  sujas.push(repetida);
  plantados.push({ linha: quantas, coluna: NOME, regra: 'espacos' }, { linha: quantas, coluna: TELEFONE, regra: 'telefone-formato' }, { linha: quantas, coluna: null, regra: 'linha-repetida' });
  const outra = [...limpas[10]];
  outra[0] = 'C900';
  outra[TELEFONE] = '(11) 97000-1234';
  sujas.push(outra);
  limpas.push([...outra]);
  plantados.push({ linha: quantas + 1, coluna: CPF, regra: 'cpf-repetido' });

  return { csv: paraCsv(CABECALHO, sujas), cabecalho: CABECALHO, limpas, plantados };
}

function cpfDe(nove) {
  const verificador = (digitos) => {
    const soma = [...digitos].reduce((total, d, i) => total + Number(d) * (digitos.length + 1 - i), 0);
    return ((soma * 10) % 11) % 10;
  };
  const dez = nove + verificador(nove);
  return dez + verificador(dez);
}
const formatar = (d) => d.replace(/(...)(...)(...)(..)/, '$1.$2.$3-$4');

function criarSorteio(semente) {
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
