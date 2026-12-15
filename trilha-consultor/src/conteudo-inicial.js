// Treinamentos de exemplo. Regras gerais de consórcio (Lei 11.795/2008); cada
// administradora tem contrato e regulamento próprios, e são eles que valem.
// Nas alternativas, a primeira é sempre a certa. A ordem é embaralhada ao exibir.

export const TRILHAS = [
  {
    titulo: 'Consórcio do começo',
    descricao: 'O que é, quanto custa e como alguém recebe o crédito. Base para qualquer conversa de venda.',
    publicada: true,
    aulas: [
      {
        titulo: 'Como um grupo funciona',
        texto: `Consórcio é uma compra em conjunto. Um grupo de pessoas paga parcelas todo mês para um fundo comum, e esse fundo compra o bem de alguns participantes por vez.

A administradora organiza o grupo, cobra as parcelas e faz as assembleias. Ela precisa de autorização do Banco Central para funcionar.

Cada participação no grupo se chama cota. Uma pessoa pode ter mais de uma.`,
      },
      {
        titulo: 'O que compõe a parcela',
        texto: `A parcela tem o fundo comum, que forma o crédito, e a taxa de administração, que paga o serviço da administradora. Pode ter também fundo de reserva e seguro, se estiverem no contrato.

Consórcio não tem juros de financiamento, mas tem custo: a taxa de administração. Dizer só que "não tem juros" e parar por aí deixa o cliente com uma ideia errada.

O valor do crédito costuma ser corrigido por um índice previsto em contrato. Quando o crédito sobe, a parcela sobe junto.`,
      },
      {
        titulo: 'Contemplação',
        texto: `Ser contemplado é ganhar o direito de usar o crédito. Acontece na assembleia, por sorteio ou por lance.

No sorteio, todas as cotas em dia concorrem. No lance, o participante oferece adiantar parte do que deve.

Ninguém sabe quando uma cota vai ser contemplada. Pode ser no primeiro mês ou no último.`,
      },
    ],
    questoes: [
      {
        enunciado: 'O cliente pergunta: "Então consórcio não tem custo nenhum?" Qual é a melhor resposta?',
        explicacao: 'Não há juros de financiamento, mas a taxa de administração é um custo e precisa ser dita.',
        alternativas: [
          'Não tem juros de financiamento, mas tem taxa de administração, e eu mostro quanto ela dá no total.',
          'Isso mesmo, por isso é melhor que financiamento.',
          'Tem juros, mas são menores que os do banco.',
        ],
      },
      {
        enunciado: 'Quais são as formas de contemplação?',
        explicacao: 'A contemplação acontece em assembleia, por sorteio ou por lance.',
        alternativas: ['Sorteio e lance.', 'Sorteio e ordem de entrada no grupo.', 'Lance e análise de crédito.'],
      },
      {
        enunciado: 'O crédito do grupo foi corrigido para cima. O que acontece com a parcela?',
        explicacao: 'A parcela é calculada sobre o valor do crédito. Se ele sobe, ela acompanha.',
        alternativas: ['Também sobe.', 'Continua igual até o fim.', 'Só sobe para quem já foi contemplado.'],
      },
      {
        enunciado: 'Quem autoriza uma administradora de consórcios a funcionar?',
        explicacao: 'A fiscalização e a autorização são do Banco Central.',
        alternativas: ['O Banco Central.', 'A prefeitura da cidade.', 'A bolsa de valores.'],
      },
    ],
  },
  {
    titulo: 'Lance sem promessa',
    descricao: 'Como explicar lance com clareza, montar uma estratégia e nunca prometer data de contemplação.',
    publicada: true,
    aulas: [
      {
        titulo: 'Tipos de lance',
        texto: `No lance livre, cada um oferece quanto quiser e ganha a maior oferta, pela regra do grupo.

No lance fixo, o percentual é definido no regulamento. Se várias pessoas oferecem, há um critério de desempate.

No lance embutido, parte do próprio crédito paga o lance. O cliente recebe menos crédito para usar. Um crédito de R$ 200 mil com 25% embutido libera R$ 150 mil.`,
      },
      {
        titulo: 'A conversa certa',
        texto: `Comece pelo prazo do cliente. Se ele precisa do bem em uma data certa, o consórcio pode não ser a solução, e é melhor descobrir isso agora.

Mostre o histórico de lances do grupo como histórico, não como garantia: "nos últimos meses, os lances contemplados ficaram perto de tanto; o próximo pode ser diferente".

Escreva o que foi combinado. O que fica só na conversa vira reclamação.`,
      },
    ],
    questoes: [
      {
        enunciado: 'Crédito de R$ 300 mil com lance embutido de 20%. Quanto sobra para o cliente usar?',
        explicacao: '20% de 300 mil são 60 mil. Sobram 240 mil para a compra.',
        alternativas: ['R$ 240 mil.', 'R$ 300 mil.', 'R$ 360 mil.'],
      },
      {
        enunciado: 'O cliente diz: "Só fecho se você garantir a contemplação em 3 meses." O que fazer?',
        explicacao: 'Nenhum consultor controla a contemplação. Prometer data é enganar o cliente.',
        alternativas: [
          'Explicar que não há como garantir e conferir se o prazo dele combina com consórcio.',
          'Garantir, porque com um lance alto quase sempre dá certo.',
          'Dizer que é quase certo, sem colocar no papel.',
        ],
      },
      {
        enunciado: 'Como apresentar o histórico de lances do grupo?',
        explicacao: 'O passado ajuda a ter uma referência, mas a próxima assembleia pode ser diferente.',
        alternativas: [
          'Como referência do que já aconteceu, avisando que pode mudar.',
          'Como o valor que vai contemplar no próximo mês.',
          'Não mostrar, para não confundir.',
        ],
      },
      {
        enunciado: 'No lance livre, quem costuma ser contemplado?',
        explicacao: 'A maior oferta vence, conforme a regra do grupo.',
        alternativas: ['Quem faz a maior oferta.', 'Quem está há mais tempo no grupo.', 'Quem tem o maior crédito.'],
      },
    ],
  },
  {
    titulo: 'Os primeiros 90 dias do cliente',
    descricao: 'O que fazer depois da venda para o cliente entender o que comprou e continuar pagando.',
    publicada: true,
    aulas: [
      {
        titulo: 'Por que o cliente cancela cedo',
        texto: `Cancelamento no começo quase sempre nasce na venda: parcela acima do que cabe no orçamento, expectativa de contemplação rápida ou dúvida que ninguém respondeu.

Antes de fechar, pergunte quanto sobra por mês depois das contas fixas. A parcela precisa caber com folga, porque ela pode subir.`,
      },
      {
        titulo: 'Três contatos que fazem diferença',
        texto: `Na primeira semana, confirme se o cliente recebeu o contrato e sabe onde ver o boleto e as assembleias.

Antes da segunda parcela, lembre a data de vencimento e pergunte se ficou alguma dúvida.

Depois da primeira assembleia, explique o que aconteceu, mesmo que ele não tenha sido contemplado. Silêncio nessa hora parece abandono.`,
      },
    ],
    questoes: [
      {
        enunciado: 'Qual pergunta, antes da venda, mais ajuda a evitar cancelamento?',
        explicacao: 'Parcela que não cabe no orçamento é uma das causas mais comuns de desistência.',
        alternativas: ['Quanto sobra por mês depois das contas fixas?', 'Você já teve consórcio?', 'Prefere boleto ou débito?'],
      },
      {
        enunciado: 'O cliente não foi contemplado na primeira assembleia. O que fazer?',
        explicacao: 'Explicar o resultado mostra acompanhamento e ajusta a expectativa.',
        alternativas: [
          'Entrar em contato e explicar o que aconteceu.',
          'Esperar que ele pergunte.',
          'Oferecer outra cota para aumentar a chance.',
        ],
      },
      {
        enunciado: 'Por que a parcela precisa caber com folga?',
        explicacao: 'O crédito é corrigido ao longo do plano, e a parcela acompanha.',
        alternativas: ['Porque ela pode ser corrigida.', 'Porque a taxa dobra após um ano.', 'Porque o cliente é obrigado a dar lance.'],
      },
      {
        enunciado: 'Quando fazer o contato de reforço sobre o pagamento?',
        explicacao: 'Lembrar antes do vencimento evita o atraso. Depois, já é cobrança.',
        alternativas: ['Antes do vencimento da segunda parcela.', 'Só depois que atrasar.', 'No fim do primeiro ano.'],
      },
    ],
  },
  {
    titulo: 'Dados do cliente no dia a dia',
    descricao: 'Rascunho: cuidados com documentos, conversas e planilhas, segundo a LGPD.',
    publicada: false,
    aulas: [
      {
        titulo: 'O mínimo necessário',
        texto: `Peça só o que a etapa exige. Para uma simulação, nome e telefone bastam; documento só entra na proposta.

Não guarde foto de documento no celular pessoal nem repasse em grupo de mensagens.`,
      },
    ],
    questoes: [
      {
        enunciado: 'O cliente quer só uma simulação. O que pedir?',
        explicacao: 'A coleta deve se limitar ao necessário para aquela finalidade.',
        alternativas: ['Nome e telefone.', 'RG, CPF e comprovante de renda.', 'Senha do aplicativo do banco.'],
      },
    ],
  },
];
