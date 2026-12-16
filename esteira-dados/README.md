# Esteira de Dados

Importa planilhas CSV grandes para o PostgreSQL. Se o processo cair no meio, o mesmo comando **continua de onde
parou, sem perder nem duplicar nenhuma linha**. O que está errado na planilha é separado, com o motivo e a linha.

Roda no terminal, com Node.js e SQL direto. Os dados de exemplo são fictícios.

**[Ver uma execução gravada](https://renanmendonca0512.github.io/portfolio/esteira-dados/)**

## Como rodar

Precisa do Node.js 22 ou mais novo. O PostgreSQL não precisa estar instalado.

```
npm install
npm run demonstracao
```

A demonstração cria um arquivo com 20 mil linhas e defeitos, **derruba o processo duas vezes** no meio da importação,
retoma e compara o banco com o resultado esperado, valor por valor. Leva de um a cinco minutos:

```
Arquivo com 20000 linhas: 403 com defeito e 2061 repetindo um contrato.

Importando, para derrubar no 15º lote...
  processo derrubado depois de gravar 15 lotes.
Importando, para derrubar no 25º lote...
  processo derrubado depois de gravar 25 lotes.
Importando até o fim...
  mais 40 lotes gravados.

Esperado: 17536 contratos e 403 linhas rejeitadas.
Confere, valor por valor. Nada se perdeu e nada duplicou.
```

Para usar os comandos:

```
npm run esteira -- gerar exemplo.csv --linhas 5000
npm run esteira -- importar exemplo.csv
npm run esteira -- situacao
npm run esteira -- rejeitadas 1 --para corrigir.csv
```

`npm test` roda os testes. Com `BANCO_DE_TESTE` apontando para um servidor PostgreSQL vazio, roda também os de disputa
entre processos. **Esse banco é apagado.**

## Como funciona

```
arquivo ──> lotes no banco ──> trabalhadores ──> contratos
             (500 linhas)       (reservam um      rejeitadas, com o motivo
                                 lote por vez)
```

1. **Dividir.** O arquivo é lido aos poucos, sem caber inteiro na memória, e vira lotes guardados no banco.
2. **Reservar.** Cada trabalhador pega um lote com `for update skip locked`, que pula o que outro está pegando. A
   reserva tem prazo: se ele cair, o lote volta para a fila.
3. **Gravar.** Contratos, linhas rejeitadas e a marca de "feito" entram na **mesma transação**. Não existe o instante
   em que o lote foi gravado e não foi marcado.
4. **Errou?** Tenta de novo depois de 1, 2, 4 e 8 segundos. Na quinta falha, o lote é separado e os outros seguem.

As consultas principais estão em `sql/`.

## Decisões

- **A fila fica no PostgreSQL, e não num serviço de filas.** Com os dois separados, sempre haveria uma brecha entre
  gravar a linha e dar baixa na fila.
- **O mais recente vale, não o último a chegar.** Os lotes terminam fora de ordem e os arquivos podem vir trocados. A
  data de atualização decide; no empate, o arquivo e a linha de número maior.
- **O arquivo é reconhecido pelo conteúdo.** O mesmo arquivo com outro nome não entra duas vezes.
- **Quem perdeu a reserva não grava.** Um trabalhador que travou e voltou depois do prazo encontra a reserva com
  outro código e desiste.
- **`150000.00` é recusado.** No Brasil, `1.500` é mil e quinhentos. Adivinhar o formato trocaria valores em silêncio.
- **Valores em dinheiro vão como texto até o banco**, para não perder centavos no ponto flutuante.

## Segurança

- Consultas sempre com parâmetros. O conteúdo da planilha nunca vira SQL.
- Aspas sem fechar param a leitura, em vez de consumir a memória com um campo gigante.
- O CSV de rejeitadas neutraliza texto que viraria fórmula no Excel.
- Os textos vindos do arquivo perdem os caracteres de controle antes de aparecer no terminal.
- Os comandos que criam arquivo não substituem um que já existe.

## Limites conhecidos

- A disputa foi testada num servidor PostgreSQL com quatro processos importando o mesmo arquivo, um deles derrubado no
  meio. Não foi medida com dezenas de processos nem com a rede caindo. O banco embutido aceita um processo por vez.
- A demonstração derruba o processo, não o computador.
- O arquivo não pode ser alterado durante a importação.
- As colunas são as da planilha de contratos. Outro formato exige mudar a validação e a tabela.
- Os dados ficam sem criptografia na pasta `dados/`, que está fora do git.

## Pastas

```
sql/       tabelas, reserva e gravação
src/       leitura do CSV, validação e esteira
scripts/   demonstração da queda
test/      leitura, quedas e disputas
```
