// Carteira inventada, sempre igual para a mesma semente. Como a chance de cada cota
// cancelar sai dos pesos abaixo, dá para conferir se o treino os descobre.

export const GABARITO = {
  intercepto: -2.25,
  parcelas_atrasadas: 0.7,
  dias_de_atraso: 0.035,
  renda_comprometida: 0.065,
  debito_automatico: -0.7,
  contato_no_1o_mes: -0.5,
  deu_lance: -0.9,
  indicacao: -0.4,
  assembleias_vistas: -0.35,
  imovel: 0, // Não influi. Serve para ver se o modelo inventa importância.
};

const PRIMEIRO_MES = Date.UTC(2023, 0, 1);
const MESES = 36;
const POR_MES = 300;

export function gerarCarteira(semente = 7) {
  const sorteio = criarSorteio(semente);
  const inteiro = (de, ate) => de + Math.floor(sorteio() * (ate - de + 1));
  const acontece = (chance) => sorteio() < chance;
  const cotas = [];

  for (let m = 0; m < MESES; m++) {
    for (let i = 0; i < POR_MES; i++) {
      const rendaComprometida = Math.round(6 + 24 * (sorteio() + sorteio()) / 2 + (acontece(0.1) ? 8 : 0));
      const debito = acontece(0.45);
      // Quem compromete mais renda atrasa mais. As variáveis andam juntas, como na vida.
      const chanceDeAtraso = (debito ? 0.08 : 0.2) + (rendaComprometida - 18) * 0.008;
      const atrasadas = [1, 2, 3].filter(() => acontece(chanceDeAtraso)).length;
      const cota = {
        id: cotas.length + 1,
        venda: new Date(Date.UTC(2023, m, inteiro(1, 28))).toISOString().slice(0, 10),
        parcelas_atrasadas: atrasadas,
        dias_de_atraso: atrasadas ? inteiro(2, 12 + 8 * atrasadas) : 0,
        renda_comprometida: rendaComprometida,
        debito_automatico: debito,
        contato_no_1o_mes: acontece(0.5),
        deu_lance: acontece(0.25),
        indicacao: acontece(0.35),
        assembleias_vistas: [1, 2, 3].filter(() => acontece(0.4)).length,
        imovel: acontece(0.5),
      };
      cota.cancelou = acontece(chanceVerdadeira(cota));
      cotas.push(cota);
    }
  }
  return cotas;
}

export function chanceVerdadeira(cota) {
  const { intercepto, ...pesos } = GABARITO;
  const soma = Object.entries(pesos).reduce((s, [chave, peso]) => s + peso * cota[chave], intercepto);
  return 1 / (1 + Math.exp(-soma));
}

// Treina no passado e testa no futuro, como seria no uso. A cota é fotografada 3 meses
// depois da venda, e o desfecho só se conhece 9 meses depois dela. Por isso as vendas de
// janeiro a junho de 2025 não entram em nenhum grupo: em outubro, no dia da primeira
// previsão, ainda não se sabia se elas iam cancelar.
export function separar(cotas) {
  return {
    treino: cotas.filter((c) => c.venda < '2025-01-01'),
    espera: cotas.filter((c) => c.venda >= '2025-01-01' && c.venda < '2025-07-01'),
    teste: cotas.filter((c) => c.venda >= '2025-07-01'),
  };
}

// mulberry32: gerador pequeno e repetível. Não serve para segurança.
function criarSorteio(semente) {
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
