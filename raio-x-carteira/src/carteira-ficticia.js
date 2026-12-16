// Gera uma carteira inventada, sempre igual para a mesma semente.
// Os padrões abaixo foram colocados de propósito, para o painel ter o que achar:
//   - o cancelamento se concentra entre o 2º e o 4º mês
//   - quem atrasa as primeiras parcelas cancela mais
//   - dois consultores cancelam bem acima da média
//   - a safra de março/2026 (campanha com entrada facilitada) foi ruim

export const DATA_BASE = '2026-11-30';
const PRIMEIRA_SAFRA = [2024, 11]; // dezembro/2024 (mês começa em 0)
const SAFRAS = 24;

const EQUIPES = {
  Centro: ['Alice Prado', 'Bento Siqueira', 'Clara Nunes', 'Davi Moura', 'Elisa Ramos', 'Fábio Teles'],
  Norte: ['Gabriel Luz', 'Helena Porto', 'Igor Bastos', 'Joana Reis', 'Kauã Dias', 'Lara Pimentel'],
  Sul: ['Marcos Vidal', 'Nina Castro', 'Otávio Lins', 'Paula Freitas', 'Quitéria Alves', 'Ruan Barros'],
  Oeste: ['Sofia Mattos', 'Tiago Rocha', 'Ursula Campos', 'Vitor Salles', 'Wagner Pires', 'Yasmin Couto'],
};

const RISCO_DO_CONSULTOR = { 'Igor Bastos': 2.4, 'Ruan Barros': 2.0, 'Helena Porto': 0.45, 'Nina Castro': 0.5 };
const RISCO_POR_MES = [0.008, 0.026, 0.04, 0.032, 0.02, 0.015, 0.012, 0.01, 0.009, 0.008, 0.008, 0.007];
const SEGMENTOS = {
  imovel: { peso: 0.45, de: 150, ate: 600 },
  auto: { peso: 0.4, de: 40, ate: 140 },
  servicos: { peso: 0.15, de: 15, ate: 40 },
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

const texto = (data) => data.toISOString().slice(0, 10);
const somarDias = (data, dias) => new Date(data.getTime() + dias * 86_400_000);

function somarMeses(data, meses) {
  const alvo = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(data.getUTCDate(), ultimoDia));
  return alvo;
}

export function gerarCarteira(semente = 2026) {
  const sorteio = criarSorteio(semente);
  const inteiro = (de, ate) => de + Math.floor(sorteio() * (ate - de + 1));
  const base = new Date(`${DATA_BASE}T00:00:00Z`);
  const cotas = [];
  const parcelas = [];

  const consultores = Object.entries(EQUIPES).flatMap(([unidade, nomes]) =>
    nomes.map((nome) => ({ nome, unidade, ritmo: 2 + sorteio() * 4 })),
  );
  // Quem acabou de entrar tem poucas vendas: serve para testar a amostra pequena.
  const novatos = new Set(['Yasmin Couto', 'Fábio Teles']);

  for (let s = 0; s < SAFRAS; s++) {
    const inicio = new Date(Date.UTC(PRIMEIRA_SAFRA[0], PRIMEIRA_SAFRA[1] + s, 1));
    const diasNoMes = somarDias(somarMeses(inicio, 1), -1).getUTCDate();
    const campanha = texto(inicio) === '2026-03-01';

    for (const consultor of consultores) {
      if (novatos.has(consultor.nome) && s < 15) continue;
      const ritmo = novatos.has(consultor.nome) ? 2 : consultor.ritmo;
      const vendas = Math.round(ritmo * (0.5 + sorteio()) * (campanha ? 1.6 : 1));

      for (let v = 0; v < vendas; v++) {
        const venda = somarDias(inicio, inteiro(0, diasNoMes - 1));
        const segmento = sortearSegmento(sorteio);
        const faixa = SEGMENTOS[segmento];
        const risco = (RISCO_DO_CONSULTOR[consultor.nome] ?? 1) * (campanha ? 1.9 : 1);

        const id = cotas.length + 1;
        const pagamentos = [1, 2, 3].map((numero) => {
          const atrasou = sorteio() < (numero === 1 ? 0.05 : 0.16) * Math.sqrt(risco);
          const vence = somarMeses(venda, numero - 1);
          return { numero, vence, atrasou, pago: somarDias(vence, atrasou ? inteiro(3, 25) : -inteiro(0, 2)) };
        });
        const atrasos = pagamentos.filter((p) => p.atrasou).length;

        const cancelamento = sortearCancelamento({ sorteio, inteiro, venda, risco: risco * (1 + atrasos * 1.1) });
        const cancelada = cancelamento && cancelamento <= base ? cancelamento : null;

        cotas.push({
          consultor: consultor.nome,
          unidade: consultor.unidade,
          contrato: `CT-${String(id).padStart(5, '0')}`,
          segmento,
          credito: inteiro(faixa.de, faixa.ate) * 1000,
          vendida_em: texto(venda),
          cancelada_em: cancelada && texto(cancelada),
        });
        const fim = cancelada ?? base;
        for (const p of pagamentos) {
          if (p.vence > fim) continue;
          const pago = p.pago < venda ? venda : p.pago;
          parcelas.push({
            contrato: cotas.at(-1).contrato,
            numero: p.numero,
            vence_em: texto(p.vence),
            pago_em: pago <= fim ? texto(pago) : null,
          });
        }
      }
    }
  }

  return {
    unidades: Object.keys(EQUIPES),
    consultores: consultores.map(({ nome, unidade }) => ({ nome, unidade })),
    cotas,
    parcelas,
  };
}

function sortearSegmento(sorteio) {
  let resto = sorteio();
  for (const [nome, { peso }] of Object.entries(SEGMENTOS)) {
    if ((resto -= peso) < 0) return nome;
  }
  return 'servicos';
}

function sortearCancelamento({ sorteio, inteiro, venda, risco }) {
  for (let mes = 0; mes < 24; mes++) {
    const chance = (RISCO_POR_MES[mes] ?? 0.005) * risco;
    if (sorteio() < chance) return somarDias(somarMeses(venda, mes), inteiro(1, 27));
  }
  return null;
}
