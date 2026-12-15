import { cartaNoMes, simularConsorcio, simularFinanciamento, taxaMensal } from './consorcio.js';

// Os dois caminhos terminam com o mesmo bem. Ele vale a carta menos o lance embutido, e o
// preço acompanha o reajuste da carta.
export const valorDoBem = ({ carta, embutido }) => carta * (1 - embutido);

// Custo em dinheiro de hoje: quanto seria preciso ter guardado agora, rendendo a taxa informada,
// para fazer todos os pagamentos. É o que permite comparar quem paga cedo com quem paga tarde.
export function custoDoConsorcio(plano, contemplacao) {
  const { meses, recebido, ...resto } = simularConsorcio(plano, contemplacao);
  const desconto = 1 + taxaMensal(plano.rendimento);
  let hoje = 0, parcelas = 0, espera = 0;
  for (const { mes, parcela, lance } of meses) {
    parcelas += parcela;
    hoje += (parcela + lance) / desconto ** mes;
  }
  // Até receber a carta, a pessoa segue pagando aluguel ou outro gasto.
  for (let mes = 1; mes <= contemplacao; mes++) {
    const gasto = plano.esperaPorMes * (1 + plano.reajuste) ** Math.floor((mes - 1) / 12);
    espera += gasto;
    hoje += gasto / desconto ** mes;
  }
  // Sem lance embutido, a carta vem maior do que o bem. O que sobra volta para a pessoa.
  const sobra = recebido.credito - cartaNoMes(plano, contemplacao) * (1 - plano.embutido);
  hoje -= sobra / desconto ** contemplacao;
  return { ...resto, meses, recebido, parcelas, espera, sobra, desembolso: parcelas + recebido.lanceDoBolso + espera - sobra, hoje };
}

export function custoDoFinanciamento(plano) {
  const valor = valorDoBem(plano);
  const financiamento = simularFinanciamento({
    valor, entrada: valor * plano.entrada, jurosAoAno: plano.jurosAoAno, parcelas: plano.parcelasFinanciamento,
  });
  const desconto = 1 + taxaMensal(plano.rendimento);
  const hoje = financiamento.meses.reduce((soma, { mes, parcela }) => soma + parcela / desconto ** mes, financiamento.entrada);
  const parcelas = financiamento.parcela * financiamento.meses.length;
  return { ...financiamento, valor, parcelas, desembolso: financiamento.entrada + parcelas, hoje };
}

// Ninguém sabe o mês da contemplação. Em vez de escolher um, calcula todos.
export function comparar(plano) {
  const financiamento = custoDoFinanciamento(plano);
  const porMes = Array.from({ length: plano.prazo }, (_, i) => ({ mes: i + 1, hoje: custoDoConsorcio(plano, i + 1).hoje }));
  return { financiamento, porMes, leitura: ler(porMes, financiamento.hoje) };
}

function ler(porMes, limite) {
  const melhores = porMes.filter((m) => m.hoje < limite).map((m) => m.mes);
  if (!melhores.length) return { tipo: 'nenhum' };
  if (melhores.length === porMes.length) return { tipo: 'todos' };
  const [primeiro, ultimo] = [melhores[0], melhores.at(-1)];
  const seguidos = ultimo - primeiro + 1 === melhores.length;
  if (seguidos && primeiro === 1) return { tipo: 'ate', mes: ultimo };
  if (seguidos && ultimo === porMes.length) return { tipo: 'desde', mes: primeiro };
  return { tipo: 'alguns', quantos: melhores.length };
}

export const cenarios = (prazo) => [
  { id: 'cedo', nome: 'Cedo', mes: Math.max(1, Math.round(prazo * 0.1)) },
  { id: 'meio', nome: 'No meio', mes: Math.round(prazo / 2) },
  { id: 'fim', nome: 'No fim', mes: prazo },
];

// [mínimo, máximo, é percentual, nome]
export const CAMPOS = {
  carta: [1_000, 10_000_000, false, 'O valor da carta'],
  prazo: [12, 420, false, 'O prazo'],
  taxa: [0, 60, true, 'A taxa de administração'],
  fundo: [0, 20, true, 'O fundo de reserva'],
  reajuste: [0, 30, true, 'O reajuste'],
  lance: [0, 100, true, 'O lance'],
  embutido: [0, 60, true, 'O lance embutido'],
  esperaPorMes: [0, 100_000, false, 'O gasto enquanto espera'],
  jurosAoAno: [0, 100, true, 'Os juros do financiamento'],
  parcelasFinanciamento: [1, 420, false, 'O prazo do financiamento'],
  entrada: [0, 95, true, 'A entrada'],
  rendimento: [0, 40, true, 'O rendimento'],
};

// Recebe os textos da tela. Devolve o plano, ou os erros por campo.
export function lerPlano(textos) {
  const plano = { uso: textos.uso === 'parcela' ? 'parcela' : 'prazo' }, erros = {};
  for (const [campo, [minimo, maximo, percentual, nome]] of Object.entries(CAMPOS)) {
    const n = lerNumero(String(textos[campo] ?? ''));
    const inteiro = campo === 'prazo' || campo === 'parcelasFinanciamento';
    const limites = `de ${minimo.toLocaleString('pt-BR')} a ${maximo.toLocaleString('pt-BR')}${percentual ? '%' : ''}`;
    if (n === null || n < minimo || n > maximo) erros[campo] = `${nome} vai ${limites}.`;
    else if (inteiro && !Number.isInteger(n)) erros[campo] = `${nome} é em meses inteiros.`;
    else plano[campo] = percentual ? n / 100 : n;
  }
  if (plano.embutido > plano.lance) erros.embutido = 'O embutido é uma parte do lance, então não pode ser maior que ele.';
  return Object.keys(erros).length ? { erros } : { plano };
}

// "300.000", "300000" e "0,5" valem. "1.5" não: o ponto separa milhares.
export function lerNumero(texto) {
  const limpo = texto.trim().replace(/^R\$\s*|\s*%$/g, '');
  return /^(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/.test(limpo) ? Number(limpo.replaceAll('.', '').replace(',', '.')) : null;
}

export const EXEMPLO = {
  carta: '300.000', prazo: '180', taxa: '18', fundo: '2', reajuste: '5', lance: '30', embutido: '15', uso: 'prazo',
  esperaPorMes: '1.200', jurosAoAno: '12', parcelasFinanciamento: '360', entrada: '20', rendimento: '9',
};
