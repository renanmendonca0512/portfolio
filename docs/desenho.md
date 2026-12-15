# Desenho do portfólio

## Para quê

Mostrar, com código aberto e executável, trabalho útil para uma operação de consórcio: análise de
carteira, treinamento e ferramentas comerciais. O leitor principal trabalha com dados, então o
SQL e as definições dos indicadores precisam estar à vista.

## Regras que valem para todos

- JavaScript (Node.js 22+), Express e JavaScript puro na tela. Dependência só quando compensa.
- SQL direto, sem ORM, sempre com parâmetros.
- Só dados fictícios. Nenhum nome, marca ou número de empresa ou cliente real.
- Cada projeto roda sozinho, tem README e testes.
- Nada de histórico de commits simulado nem texto afirmando que o código foi feito sem IA.

## Projetos, na ordem de construção

| Ordem | Projeto | Pasta | Banco |
|---|---|---|---|
| 1 | Raio-X da Carteira: em que mês as cotas cancelam | `raio-x-carteira` | PostgreSQL |
| 2 | Mini SQL: interpretador de SQL sobre CSV | `mini-sql` | - |
| 3 | Trilha do Consultor: treinamentos, quizzes e resultado | `trilha-consultor` | SQLite |
| 4 | Assembleia ao Vivo: lances em tempo real | `assembleia-ao-vivo` | PostgreSQL |
| 5 | Alerta de Cancelamento: regressão logística sem bibliotecas | `alerta-cancelamento` | - |
| 6 | Esteira de Dados: importação que retoma de onde parou | `esteira-dados` | PostgreSQL |
| 7 | Fila Justa: distribuição de leads por regra | `fila-justa` | SQLite |
| 8 | Planilha Viva: fórmulas e grafo de dependências | `planilha-viva` | - |
| 9 | Confere Planilha: limpeza de dados no navegador | `confere-planilha` | - |
| 10 | Lance Certo: simulador de consórcio | `lance-certo` | - |

Na página inicial, quatro em destaque: Raio-X, Mini SQL, Trilha do Consultor e Assembleia ao Vivo.

## Decisões e alternativas

- **Projetos separados, não um sistema só.** Cada um pode ser aberto e entendido em minutos. O custo
  é repetir um pouco de código, como o login.
- **PostgreSQL sem instalação.** Sem `DATABASE_URL`, os projetos usam o PGlite, que é o PostgreSQL
  compilado para rodar dentro do Node. Com `DATABASE_URL`, usam um servidor. O SQL é o mesmo.
  Alternativas descartadas: exigir Docker (atrapalha quem só quer ver funcionando) e usar SQLite em
  tudo (perderia recursos que as análises usam).
