# Assembleia ao Vivo

Simula uma assembleia de consórcio em tempo real. Cada pessoa entra com a sua cota, dá o lance até o
relógio zerar e, no fim, **confere o sorteio no próprio navegador**, sem precisar confiar no servidor.

Serve para treinar consultores: ver a disputa por dentro ensina mais que explicar. Node.js, PostgreSQL,
WebSocket e JavaScript puro na tela. Nenhum dado é real.

## Como rodar

Precisa do Node.js 22 ou mais novo. O PostgreSQL não precisa estar instalado.

```
npm install
npm start
```

Abra http://localhost:4340, crie uma assembleia e copie os códigos. Em outra aba, entre com um deles. Com
pouca gente, o botão **Simular lances** preenche as cotas vazias, sempre identificadas como simuladas.

`npm test` roda os testes.

## Como saber que o sorteio foi justo

1. Antes dos lances, o servidor sorteia uma semente secreta e publica o hash dela. É um compromisso: a
   semente não pode mais ser trocada sem que o hash deixe de bater.
2. As cotas dão os lances, sem ver o valor das outras.
3. No fim, a semente é revelada. A cota sorteada sai do hash de *semente + todos os lances*.
4. O navegador de cada um refaz a conta com o compromisso que ele mesmo guardou no começo.

Como os lances entram na conta, conhecer a semente antes não basta para saber quem ganha. O código da conta
é um só, `public/sorteio.js`, usado pelo servidor e pelo navegador.

Um detalhe: fazer só `hash % quantidade` favoreceria levemente as primeiras cotas. A sobra é descartada e
sorteada de novo, e um teste de qui-quadrado confere o equilíbrio.

## O lance do último segundo

É a parte mais delicada, e quem resolve é o banco:

- Vale a hora do PostgreSQL, não a do navegador nem a do servidor.
- O lance trava a linha da assembleia em modo compartilhado (`for share`), e a apuração, em modo exclusivo
  (`for update`). Vários lances andam juntos, mas nenhum entra no meio da apuração.
- Depois de esperar a trava, o lance confere a hora outra vez, com `clock_timestamp()`. A função `now()`
  devolveria a hora em que a transação começou, e um lance atrasado passaria.
- Se o servidor cair com os lances abertos, ao voltar ele encontra a assembleia e a encerra.

Os avisos saem por `LISTEN/NOTIFY`, dentro da transação. Ninguém fica sabendo de um lance que não foi gravado.

## Segurança

| Risco | O que foi feito |
|---|---|
| Ver o lance dos outros | O servidor só envia os valores depois do fim, nem o condutor os recebe antes |
| Adivinhar o código de uma cota | São 31¹⁰ combinações, e 20 erros por minuto bloqueiam o endereço |
| Código vazar em histórico ou registro | Vai na primeira mensagem, nunca no endereço. No banco, só o hash |
| Outro site abrir conexão em seu nome | Origem conferida antes de aceitar o WebSocket |
| Derrubar o servidor com mensagens | Limite de tamanho, de frequência, de conexões e de tempo para se identificar |
| Injeção de SQL e XSS | Consultas com parâmetros, texto nunca vira HTML e CSP sem script externo |

## Limites conhecidos

- As regras são simplificadas. Em grupos reais, o sorteio costuma seguir a Loteria Federal, e o contrato define
  os tipos de lance e o desempate.
- Quem opera o servidor conhece a semente e poderia incluir um lance de última hora para mudar o resultado.
  Evitar isso exige uma fonte de fora, como a própria Loteria Federal.
- Os testes usam o PGlite, que tem uma conexão só. As travas foram escritas para vários servidores, mas a
  disputa real entre eles não foi testada. Com mais de um, a contagem de presentes seria só a de cada servidor.
- Quem cria a assembleia recebe os códigos de todas as cotas. Assembleias são apagadas depois de 7 dias.

## Pastas

```
sql/       tabelas
src/       regras, banco e conexões em tempo real
public/    telas, sorteio e conferência
test/      regras, sorteio e tempo real
```
