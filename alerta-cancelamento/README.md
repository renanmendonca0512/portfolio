# Alerta de Cancelamento

Três meses depois da venda, aponta quais cotas de consórcio têm mais risco de cancelar até o nono mês, e
**explica o motivo de cada uma**. É uma regressão logística sem bibliotecas, treinada no próprio navegador.

A carteira é inventada e gerada pelo projeto.

## Como rodar

Precisa do Node.js 22 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:4350. `npm test` roda os testes.

## O resultado

Se a equipe conseguir falar com 300 das 1.800 cotas do teste:

| Quem recebe o contato | Cancelamentos alcançados, de 315 |
|---|---|
| As 300 primeiras do modelo | 141 |
| As 300 que mais atrasaram | 125 |
| 300 sem critério | 53 |

A comparação que importa é com a **regra simples**, e não com o acaso: ligar para quem atrasou já funciona bem
e não custa nada. O modelo alcança **16 cancelamentos a mais, com margem de 95% entre 2 e 30**. Ele provavelmente
ajuda, mas o tamanho da ajuda é incerto: num grupo de 1.800 cotas, parte da diferença pode ser sorte. Com 100
contatos, por exemplo, a margem passa pelo zero, e não dá para dizer que o modelo é melhor que a regra. A tela mostra
a margem para cada quantidade de contatos.

## Como sei que está certo

- **A carteira tem gabarito.** Ela é gerada com pesos conhecidos, e um teste confere se o treino os encontra. Em
  10 carteiras, a margem de 95% tem de conter o peso verdadeiro em perto de 95% das vezes.
- **Uma das variáveis não influi em nada.** O tipo de carta entra com peso zero, para ver se o modelo inventaria
  uma importância. Ele responde "sem efeito claro".
- **A margem da vantagem foi posta à prova.** Ela vem de 1.000 sorteios do grupo de teste, com repetição (*bootstrap*).
  Um teste gera outras 24 carteiras e confere se as margens contêm a vantagem média delas.
- **Um caso se resolve na mão.** Com uma variável só, de sim ou não, o peso e o erro padrão têm fórmula direta, e o
  treino chega aos mesmos números.

## Decisões

- **Treina no passado e testa no futuro.** Sortear as cotas entre treino e teste daria um resultado melhor do
  que o da vida real. As vendas do 1º semestre de 2025 ficam fora dos dois grupos: no dia da primeira previsão,
  ainda não se sabia se elas iam cancelar.
- **Método de Newton, e não descida de gradiente.** Converge em 7 voltas, sem taxa de aprendizado para ajustar, e
  entrega a margem de erro de cada peso.
- **Empate é empate.** Muitas cotas têm a mesma nota na regra simples. A ordem entre elas não conta a favor nem contra.
- **O que ficou de fora.** Idade, sexo, endereço e nome do consultor não são usados.

## Limites conhecidos

- O modelo aponta risco, não causa. Saber se o contato evita o cancelamento exige sortear quem recebe a ligação.
- O acerto é alto porque a carteira foi inventada com regras simples. Ele não diz nada sobre uma carteira real.
- Só entram cotas que chegaram ativas ao terceiro mês. Quem cancela antes precisa de outro cuidado.
- Não há tela para abrir uma carteira própria. Com dados reais, seria preciso cuidar também da base legal (LGPD),
  do acesso à lista e de um novo teste periódico.

## Pastas

```
src/       regressão, medidas de acerto, variáveis e carteira
pagina/    tela e gráficos
test/      contas conferidas com resultados conhecidos
```
