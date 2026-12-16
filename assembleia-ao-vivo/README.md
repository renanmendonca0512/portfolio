# Assembleia ao Vivo

Simula uma assembleia de consórcio em tempo real. Cada pessoa entra com a sua cota, dá o lance até o
relógio zerar e, no fim, **confere o sorteio no próprio navegador**. Quem opera o servidor não consegue escolher quem
ganha sem que a conferência acuse.

Serve para treinar consultores: ver a disputa por dentro ensina mais que explicar. Node.js, PostgreSQL,
WebSocket e JavaScript puro na tela. Nenhum dado é real.

## Como rodar

Precisa do Node.js 22 ou mais novo. O PostgreSQL não precisa estar instalado.

```
npm install
npm start
```

O sorteio usa um número público da internet. Sem conexão, a assembleia espera por ele.

Abra http://localhost:4340, crie uma assembleia e copie os códigos. Em outra aba, entre com um deles. Com
pouca gente, o botão **Simular lances** preenche as cotas vazias, sempre identificadas como simuladas.

`npm test` roda os testes. Com `BANCO_DE_TESTE` apontando para um servidor PostgreSQL vazio, roda também os de disputa
entre conexões. **Esse banco é apagado.**

## Como saber que o sorteio foi justo

O sorteio usa o [drand](https://drand.love), um número gerado em conjunto por várias organizações e publicado a cada
3 segundos. Nenhuma delas, sozinha, sabe o próximo.

1. Na abertura, o servidor anuncia **qual rodada** do drand vai decidir: uma que nasce de 10 a 13 segundos depois do
   fim dos lances.
2. As cotas dão os lances, sem ver o valor das outras.
3. Os lances fecham e aparecem para todos, com o resultado ainda impossível de saber.
4. O número nasce. A cota sorteada sai do hash de *número + todos os lances*.
5. O navegador de cada um busca o número direto no drand, compara os lances com os que recebeu antes e refaz a conta.

A primeira versão usava uma semente secreta do servidor, publicada antes em forma de hash. Parecia justo, mas não era:
quem conhecia a semente e dava o último lance escolhia a cota sorteada. Numa simulação com 30 cotas, conseguiu em 20
de 20 tentativas. Por isso o número passou a vir de fora e a nascer depois.

O que não dá para conferir aparece como dúvida, e não como certo. É o caso de quem entra depois do fim. O código da
conta é um só, `public/sorteio.js`, usado pelo servidor e pelo navegador.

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
| Escolher quem ganha | O número do sorteio vem de fora e nasce depois que os lances aparecem para todos |
| Ver o lance dos outros | O servidor só envia os valores depois de fechar, e nem o condutor os recebe antes |
| Adivinhar o código de uma cota | São 31¹⁰ combinações, e 20 erros por minuto bloqueiam o endereço |
| Código vazar em histórico ou registro | Vai na primeira mensagem, nunca no endereço. No banco, só o hash |
| Outro site abrir conexão em seu nome | Origem conferida antes de aceitar o WebSocket |
| Derrubar o servidor com mensagens | Limite de tamanho, de frequência, de conexões e de tempo para se identificar |
| Injeção de SQL e XSS | Consultas com parâmetros, texto nunca vira HTML e CSP sem script externo |

## Limites conhecidos

- As regras são simplificadas. Em grupos reais, o sorteio costuma seguir a Loteria Federal, e o contrato define
  os tipos de lance e o desempate.
- A conferência vale para quem estava conectado quando os lances fecharam, e usa o relógio do computador da pessoa. A
  assinatura do drand não é verificada no navegador: confia-se no endereço oficial.
- Quem opera o servidor lê os lances no banco antes do fim, mesmo que as telas não mostrem.
- As travas foram testadas com duas aplicações no mesmo PostgreSQL e 200 lances no instante do fechamento. Com mais de
  um servidor, a contagem de presentes é só a de cada um.
- Quem cria a assembleia recebe os códigos de todas as cotas. Assembleias são apagadas depois de 7 dias.

## Pastas

```
sql/       tabelas
src/       regras, banco e conexões em tempo real
public/    telas, sorteio e conferência
test/      regras, sorteio e tempo real
```
