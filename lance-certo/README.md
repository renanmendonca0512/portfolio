# Lance Certo

Simula um consórcio com lance e compara com um financiamento. Como ninguém sabe quando a contemplação vem, a conta é
feita para **todos os meses possíveis**, e a tela responde até que mês o consórcio custa menos.

É uma simulação, e não uma oferta. As taxas são exemplos.

## Como rodar

Precisa do Node.js 22 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:4390. `npm test` roda os testes.

## Como as contas são feitas

- **Parcela do consórcio:** carta × (100% + taxa de administração + fundo de reserva) ÷ prazo. A cada 12 meses a carta é
  reajustada, e a parcela sobe junto.
- **Lance:** abate do que falta pagar e reduz o prazo ou a parcela. A parte embutida sai da própria carta, então o crédito
  recebido fica menor.
- **Base do lance:** sobre a carta, ou sobre a carta mais as taxas, conforme a administradora. A escolha muda o resultado:
  com 20% de taxas, um lance de 30% sobre o total equivale a 36% da carta.
- **Seguro:** opcional nos dois lados, em % ao mês do que falta pagar.
- **Financiamento:** tabela Price, com parcela fixa.
- **Custo em dinheiro de hoje:** quanto seria preciso ter guardado agora, rendendo a taxa informada, para fazer todos os
  pagamentos. Somar parcelas de 15 anos com parcelas de 30 anos não diz qual caminho é mais barato.

A tela mostra cada fórmula com os números que você digitou.

## Como sei que está certo

Os testes conferem casos resolvidos na mão e propriedades que sempre valem:

- parcelas mais lance somam exatamente 100% da carta mais as taxas, em 60 combinações de lance e mês;
- um financiamento descontado aos seus próprios juros volta ao preço do bem;
- sem rendimento, o custo em dinheiro de hoje é a soma simples dos pagamentos.

## Decisões

- **Compara o mesmo bem.** Quem usa lance embutido recebe menos crédito. O financiamento é calculado sobre esse valor, e,
  se a contemplação vier sem lance embutido, a sobra da carta é descontada do custo.
- **Esperar custa.** Quem faz consórcio para sair do aluguel segue pagando aluguel até a contemplação. Sem essa linha, o
  consórcio pareceria melhor do que é.
- **O link guarda a simulação depois do `#`.** Essa parte do endereço não é enviada ao servidor. Quem recebe o link vê os
  mesmos números.
- **No fim do plano não há lance a dar.** O lance é limitado ao que ainda falta pagar.

## Limites conhecidos

- Não inclui cartório, impostos, TR nem a devolução do fundo de reserva.
- O reajuste é fixo, e o preço do bem sobe junto com a carta.
- Não calcula a chance de o lance vencer, que depende dos outros participantes.
- O seguro é uma taxa fixa por mês sobre o que falta pagar. Cada contrato tem a sua regra, e o exemplo começa com zero.

## Pastas

```
src/       consórcio, financiamento e comparação
pagina/    tela e gráfico
test/      casos resolvidos e propriedades das contas
```
