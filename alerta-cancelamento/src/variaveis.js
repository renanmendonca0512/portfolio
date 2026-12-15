// O que o modelo pode olhar. Tudo é conhecido no dia da foto (3 meses depois da venda)
// e descreve a cota. Idade, sexo, endereço e nome do consultor ficam de fora de propósito.
const simNao = (sim, nao) => (v) => (v ? sim : nao);

export const VARIAVEIS = [
  {
    chave: 'parcelas_atrasadas', nome: 'Parcelas pagas com atraso, por parcela',
    dizer: (v) => (v === 0 ? 'pagou as 3 primeiras em dia' : `atrasou ${v} das 3 primeiras parcelas`),
  },
  {
    chave: 'dias_de_atraso', nome: 'Maior atraso, por dia',
    dizer: (v) => (v === 0 ? 'nenhum dia de atraso' : `chegou a ${v} dias de atraso`),
  },
  { chave: 'renda_comprometida', nome: 'Parcela sobre a renda informada, por ponto', dizer: (v) => `parcela ocupa ${v}% da renda informada` },
  { chave: 'debito_automatico', nome: 'Paga no débito automático', dizer: simNao('paga no débito automático', 'não usa débito automático') },
  { chave: 'contato_no_1o_mes', nome: 'Recebeu contato no 1º mês', dizer: simNao('recebeu contato no 1º mês', 'não recebeu contato no 1º mês') },
  { chave: 'deu_lance', nome: 'Já deu lance', dizer: simNao('já deu lance', 'ainda não deu lance') },
  { chave: 'indicacao', nome: 'Veio por indicação', dizer: simNao('veio por indicação', 'não veio por indicação') },
  {
    chave: 'assembleias_vistas', nome: 'Assembleias acompanhadas, por assembleia',
    dizer: (v) => ['não acompanhou nenhuma assembleia', 'acompanhou 1 assembleia', 'acompanhou 2 assembleias', 'acompanhou as 3 assembleias'][v],
  },
  { chave: 'imovel', nome: 'É carta de imóvel', dizer: simNao('carta de imóvel', 'carta de veículo') },
];

export const emLinha = (cota) => VARIAVEIS.map(({ chave }) => Number(cota[chave]));
