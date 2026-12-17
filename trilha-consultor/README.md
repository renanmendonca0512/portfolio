# Trilha do Consultor

Treinamentos curtos com quiz para quem vende consórcio. O gestor vê onde a equipe erra, e a direção vê
se o treinamento **mudou as vendas de verdade**. Node.js, SQLite e JavaScript puro na tela.

Pessoas, vendas e resultados são fictícios e gerados pelo próprio projeto.

**[Abrir a versão online](https://renanmendonca0512.github.io/portfolio/trilha-consultor/)**: o mesmo código do servidor roda dentro do navegador, com um banco só seu, que some ao
fechar a aba. Nela, a criptografia das senhas é mais leve e não há limite de tentativas, porque não há outra pessoa usando.

## Como rodar

Precisa do Node.js 22.13 ou mais novo. O SQLite já vem com ele.

```
npm install
npm run popular
npm start
```

Abra http://localhost:4330. A senha de demonstração é `trilha-demo`.

| E-mail | Perfil | O que faz |
|---|---|---|
| `consultor@exemplo.test` | Consultor | Lê as aulas e responde os quizzes |
| `gestor@exemplo.test` | Gestor da unidade Norte | Acompanha a própria equipe |
| `admin@exemplo.test` | Admin | Vê todas as equipes, escreve trilhas, cadastra pessoas, importa vendas e mede o resultado |

`npm test` roda os testes.

## A trilha mudou as vendas?

O jeito comum de responder é comparar as vendas de quem fez, antes e depois. Isso engana: se o mercado
subiu no período, todo mundo vendeu mais, com ou sem curso.

Aqui, cada pessoa que concluiu é comparada, **nas mesmas datas**, com quem ainda não tinha concluído. O
que conta é a diferença entre as duas variações (o método se chama *diferença das diferenças*).

Os dados fictícios foram montados para mostrar isso. Em vendas por pessoa, em 60 dias:

| Trilha | Fizeram | Não fizeram | Diferença | Margem |
|---|---|---|---|---|
| Consórcio do começo | +0,8 | +1,6 | −0,8 | ±2,1 |
| Lance sem promessa | +5,1 | +1,7 | **+3,4** | ±2,4 |

No antes e depois simples, as duas pareceriam funcionar. Só a segunda passa da margem de erro.

As pessoas terminam em datas diferentes. Por isso, a conta é feita separadamente em cada janela de datas, e só
depois se tira a média. Misturar as janelas faria uma virada do mercado parecer efeito do curso. Como a mesma pessoa pode
servir de comparação em várias janelas, a margem de 95% é medida tirando uma pessoa por vez e refazendo a conta
(*jackknife*).

Para conferir, o teste em `test/regras.test.js` cria 300 equipes em que o curso não faz nada. A conta acusa efeito
em 5% delas, que é o erro esperado de uma margem de 95%.

A consulta está em `sql/resultado.sql`, e a conta, em `src/analise.js`.

Quem entrou ou saiu da empresa no meio do período fica fora da comparação: os dias sem vendas dessa pessoa não são dias
fracos.

**O que a conta não resolve:** quem escolhe estudar pode já ser mais dedicado. Para ter certeza, seria
preciso sortear quem faz a trilha primeiro. A tela avisa isso.

## Regras

- O quiz abre depois de todas as aulas. Para concluir, é preciso acertar 70%.
- São até 3 tentativas em 24 horas. Quem reprova vê quais questões errou, mas não a resposta certa.
- Trilha publicada não muda. Se mudasse, as notas antigas e novas não seriam comparáveis.
- "Onde a equipe mais erra" conta só a primeira tentativa. Nas outras, a pessoa já viu a prova.

## Pessoas e vendas

- O admin cadastra cada pessoa. A senha inicial é sorteada, aparece uma vez e só serve para criar a definitiva.
- Quem sai perde o acesso na hora, e o histórico dela continua.
- As vendas entram por um CSV com e-mail e data, para um período informado. Importar de novo troca o que havia nele, sem
  duplicar.
- Uma linha errada barra o arquivo inteiro, e a tela diz quais são. Um período com buraco também é recusado: dias sem
  informação pareceriam dias sem vendas.

## Segurança

| Risco | O que foi feito |
|---|---|
| Ver o gabarito pelo navegador | A resposta certa nunca sai do servidor antes da aprovação |
| Furar o limite de tentativas | Conferência e gravação na mesma transação |
| Um perfil acessar o que é de outro | Permissão conferida no servidor; um teste percorre as rotas com cada perfil |
| Vazamento do banco | Senha com scrypt e sal; da sessão, só o hash do token |
| Injeção de SQL | Consultas com parâmetros |
| XSS | Aula é sempre texto, nunca HTML, e a CSP bloqueia script de fora |
| CSRF | Cookie `SameSite=Strict` e conferência da origem |
| Força bruta | Limite de tentativas de login |

Fora de produção, só o próprio computador acessa, porque a senha de demonstração é pública. Em produção, use HTTPS e `NODE_ENV=production`.

## Limites conhecidos

- O primeiro admin é criado só pelo script.
- As vendas são contadas, e não somadas em reais. Uma venda cancelada depois continua na conta.
- A aula é só texto, sem vídeo nem anexo.
- O conteúdo é geral. Antes de usar com uma equipe real, ele precisa ser revisto conforme o contrato e o
  regulamento da administradora.

## Pastas

```
sql/       tabelas e análises
src/       regras, API e dados fictícios
online/    versão para o navegador (usa a pasta navegador, na raiz)
public/    telas
test/      regras do treinamento e acesso por perfil
```
