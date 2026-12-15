import { alcance, auc, calibracao, margemDaVantagem } from './avaliacao.js';
import { gerarCarteira, separar } from './carteira.js';
import { prever, treinar } from './regressao.js';
import { emLinha } from './variaveis.js';

// O que muita equipe já faz sem modelo: liga primeiro para quem mais atrasou.
export const notaDaRegra = (cota) => cota.parcelas_atrasadas * 100 + cota.dias_de_atraso;

// As quantidades de contatos que a tela oferece: de 50 em 50.
export const PASSO = 50;

export function estudar(cotas = gerarCarteira()) {
  const { treino, espera, teste } = separar(cotas);
  const modelo = treinar(treino.map(emLinha), treino.map((c) => Number(c.cancelou)));

  const alvos = teste.map((c) => Number(c.cancelou));
  const chances = teste.map((c) => prever(modelo, emLinha(c)));
  const regra = teste.map(notaDaRegra);
  return {
    modelo,
    quantidades: { treino: treino.length, espera: espera.length, teste: teste.length },
    cancelamentos: alvos.reduce((a, b) => a + b, 0),
    auc: { modelo: auc(chances, alvos), regra: auc(regra, alvos) },
    alcance: { modelo: alcance(chances, alvos), regra: alcance(regra, alvos) },
    vantagem: margemDaVantagem(chances, regra, alvos, Array.from({ length: Math.floor(teste.length / PASSO) }, (_, i) => (i + 1) * PASSO)),
    calibracao: calibracao(chances, alvos),
    lista: teste.map((cota, i) => ({ ...cota, chance: chances[i] })).sort((a, b) => b.chance - a.chance),
  };
}
