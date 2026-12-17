# Raio-X da Carteira

Mostra **em que mês de vida as cotas de consórcio cancelam**, e em quais safras, unidades e
consultores isso se concentra. Node.js, PostgreSQL com SQL direto, sem ORM, e JavaScript puro na tela.

Todos os dados são fictícios e gerados pelo próprio projeto.

**[Abrir a versão online](https://renanmendonca0512.github.io/portfolio/raio-x-carteira/)**: o mesmo painel, com o mesmo
SQL, num PostgreSQL que roda dentro do navegador. Dá para importar a sua carteira, e ela não sai do seu computador.

## Como rodar

Precisa do Node.js 22 ou mais novo. Não precisa instalar o PostgreSQL.

```
npm install
npm run popular
npm start
```

Abra http://localhost:4310. A senha de demonstração é `carteira-demo`.

| E-mail | O que vê |
|---|---|
| `diretoria@exemplo.test` | Todas as unidades |
| `norte@exemplo.test` | Só a unidade Norte |
| `sul@exemplo.test` | Só a unidade Sul |

`npm test` roda os testes. Pare o servidor antes de usar `npm run popular`: o banco embutido aceita
um processo por vez. Com `BANCO_DE_TESTE` apontando para um servidor PostgreSQL vazio, os testes rodam nele, com a troca
da carteira disputada por várias conexões. **Esse banco é apagado.**

`npm run online` abre a versão sem servidor em http://localhost:4312.

Para usar um servidor PostgreSQL, copie `.env.example` para `.env` e preencha `DATABASE_URL`.

## Importar uma carteira

O botão **Importar carteira**, da diretoria, recebe um CSV com uma linha por cota. A própria tela tem um modelo. Aceita
datas e valores no formato brasileiro e os arquivos que o Excel salva. Com uma linha errada, nada é importado, e a
mensagem diz quais são.

## Como os números são calculados

Cada gráfico tem um botão **Ver SQL** com a consulta que rodou. As consultas estão em `sql/consultas`.

- **Data-base.** Tudo é calculado na posição da carteira, não no dia de hoje. Um relatório antigo
  aberto depois dá o mesmo número.
- **Permanência em N meses.** Só entram cotas que já tiveram tempo de completar N meses. Uma venda da
  semana passada não conta como "permaneceu 6 meses".
- **Cancelamento por mês de vida.** O divisor são as cotas que começaram aquele mês ativas, e não o
  total vendido. Dividir pelo total faria os últimos meses parecerem melhores do que são.
- **Safra.** A célula só aparece quando a safra inteira completou o mês.
- **Consultores.** A taxa vem com intervalo de Wilson de 95%. Só é destacado quem tem 20 cotas ou mais
  e o intervalo inteiro fora da média. Com 24 consultores, ainda é esperado um ou outro destaque por
  acaso: serve para decidir onde olhar, não para concluir.
- **Atraso nas primeiras parcelas.** Compara só quem chegou ativo ao 3º mês. É associação, não prova
  de que o atraso causa o cancelamento.

## Decisões

- **SQL em arquivos, sem ORM.** A análise é o produto. Quem lê SQL consegue conferir sem ler JavaScript.
- **PGlite por padrão.** É o PostgreSQL compilado para rodar dentro do Node. Quem baixa o projeto vê
  funcionando sem instalar banco, e as consultas são as mesmas do servidor.
- **`age()` ficou de fora.** Para ela, de 31/01 a 28/02 não passou um mês; para a soma de intervalos,
  passou. A lista de contratos e os gráficos discordavam, e um teste pegou.
- **Sem biblioteca de gráficos.** São uma coluna, uma barra e duas tabelas. SVG e CSS resolvem.

## Segurança

| Risco | O que foi feito |
|---|---|
| Vazamento do banco | Senha com scrypt e sal; da sessão, só o hash do token |
| Gestor ver outra unidade | A unidade é conferida no servidor em toda consulta |
| Injeção de SQL | Consultas com parâmetros e filtros com formato validado |
| XSS | Texto nunca entra como HTML, e a CSP bloqueia script de fora ou embutido |
| CSRF | Cookie `SameSite=Strict` e conferência da origem |
| Força bruta | Limite de tentativas, com a mesma resposta para e-mail que não existe |
| Fórmula maliciosa no CSV | Texto iniciado por `=`, `+`, `-` ou `@` é neutralizado |

Fora de produção, só o próprio computador acessa, porque a senha de demonstração é pública. Em produção, use HTTPS e `NODE_ENV=production`.

## Limites conhecidos

- Os padrões dos dados foram plantados de propósito (veja `src/carteira-ficticia.js`). Os números não
  descrevem nenhuma empresa.
- Não há tela para cadastrar usuários.
- Importar troca a carteira inteira. Não há atualização parcial nem histórico de posições.
- A versão online guarda tudo na memória: recarregar a página volta ao exemplo.
- O limite de tentativas fica na memória: com mais de um servidor, precisa ir para o banco.

## Pastas

```
sql/            tabelas, visões e consultas
src/            API, login e gerador da carteira fictícia
public/         telas
online/         versão sem servidor, que reusa public/, src/ e sql/. A pasta pglite/ é de terceiros
test/           contas com resultado conhecido e cenários de ataque
```
