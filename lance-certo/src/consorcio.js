// As contas do consórcio são feitas em percentual da carta, como nos contratos: o grupo deve
// 100% mais as taxas, e cada parcela paga uma fatia. O valor em reais vem da carta do mês, que
// é reajustada a cada 12 meses. Assim, quem já pagou 40% continua com 40% pagos após o reajuste.

const SOBRA = 1e-12; // resto de ponto flutuante não vira uma parcela a mais

export const cartaNoMes = ({ carta, reajuste }, mes) => carta * (1 + reajuste) ** Math.floor((mes - 1) / 12);

// `contemplacao` é o mês em que a cota é contemplada. Taxas em decimal: 0.18 é 18%.
export function simularConsorcio(plano, contemplacao) {
  const { prazo, taxa, fundo, lance, embutido, uso, seguro = 0 } = plano;
  const total = 1 + taxa + fundo;
  const fatiaInicial = total / prazo;
  let saldo = total, fatia = fatiaInicial;
  const meses = [];
  let recebido = null;

  for (let mes = 1; mes <= prazo && saldo > SOBRA; mes++) {
    const carta = cartaNoMes(plano, mes);
    const paga = Math.min(fatia, saldo);
    saldo -= paga;
    // O seguro incide sobre o que falta pagar no começo do mês.
    const linha = { mes, carta, parcela: paga * carta, seguro: (saldo + paga) * carta * seguro, lance: 0 };
    if (mes === contemplacao) {
      // No fim do plano pode faltar pagar menos do que o lance. Aí ele é só o que falta.
      const dado = Math.min(lance, Math.max(0, saldo));
      const daCarta = Math.min(embutido, dado);
      saldo -= dado;
      linha.lance = (dado - daCarta) * carta;
      recebido = { mes, carta, credito: (1 - daCarta) * carta, lanceTotal: dado * carta, lanceEmbutido: daCarta * carta, lanceDoBolso: linha.lance };
      if (uso === 'parcela' && mes < prazo) fatia = saldo / (prazo - mes);
    }
    linha.saldo = Math.max(0, saldo) * carta;
    meses.push(linha);
  }
  return { meses, recebido, fatiaInicial, fatiaDepois: fatia };
}

// Tabela Price: parcela fixa. A taxa vem ao ano e é convertida por juros compostos.
export const taxaMensal = (aoAno) => (1 + aoAno) ** (1 / 12) - 1;

export function parcelaPrice(valor, juros, parcelas) {
  return juros === 0 ? valor / parcelas : (valor * juros) / (1 - (1 + juros) ** -parcelas);
}

export function simularFinanciamento({ valor, entrada, jurosAoAno, parcelas, seguro = 0 }) {
  const juros = taxaMensal(jurosAoAno);
  const financiado = valor - entrada;
  const parcela = parcelaPrice(financiado, juros, parcelas);
  let saldo = financiado;
  const meses = Array.from({ length: parcelas }, (_, i) => {
    const doMes = saldo * juros, doSeguro = saldo * seguro;
    saldo -= parcela - doMes;
    return { mes: i + 1, parcela, juros: doMes, seguro: doSeguro, saldo: Math.max(0, saldo) };
  });
  return { entrada, financiado, juros, parcela, meses };
}
