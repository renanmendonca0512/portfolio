# Confere Planilha

Abre um cadastro em CSV, aponta o que está errado e **explica cada correção antes de fazer**. Você aceita ou recusa
por tipo de problema, ou item por item, e baixa o arquivo corrigido e um relatório. Tudo acontece no navegador: o arquivo
não é enviado a lugar nenhum, e o original não é alterado.

## Como rodar

Precisa do Node.js 22 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:4380 e clique em "Usar o exemplo". `npm test` roda os testes.

## O que ele confere

| Corrige, se você aceitar | Só aponta |
|---|---|
| Espaços sobrando | CPF inválido |
| CPF sem pontuação, ou sem o zero que o Excel apagou | O mesmo CPF com dados diferentes |
| Telefone fora do padrão, com +55 ou sem o 9 | Telefone sem DDD, com DDD que não existe ou incompleto |
| Data em outro formato, ou guardada como número pelo Excel | Data que não existe, como 31 de abril |
| Dia e mês trocados, como 03/25/2026 | Linha com colunas a mais ou a menos |
| Texto que o Excel executaria como fórmula, mesmo disfarçado com `+` ou `-` | |
| Linha repetida | |

## Como sei que está certo

O exemplo é gerado com **gabarito**: o programa monta um cadastro limpo e depois planta erros em lugares conhecidos. Os
testes fazem isso 20 vezes, com dados diferentes, e conferem que todos os erros foram achados e **nenhum alarme falso**
apareceu. Aceitando tudo, o arquivo corrigido tem de ficar igual ao limpo.

## Decisões

- **Nunca inventa dado.** Um CPF com número errado não tem conserto sem perguntar à pessoa, então ele só é apontado.
- **O que é palpite vem desmarcado.** Uma data no futuro pode estar com dia e mês trocados ou ser um vencimento. A remoção
  de linhas também depende de você marcar.
- **Avisa o que não dá para saber.** 04/05 pode ser abril ou maio. Se algumas datas da coluna vieram trocadas, a tela diz
  quantas outras podem ter o mesmo problema.
- **Nada é convertido na leitura.** Os valores ficam como texto do começo ao fim. Uma célula sem problema sai igual à que entrou.
- **Linha torta não é conferida por coluna.** Com os dados uma casa para o lado, tudo pareceria errado. Sai um aviso só.

- **Fórmula é procurada em toda parte**, inclusive no título, numa coluna de CPF e em linha torta. Números como `-5` e
  telefones como `+55 11...` não são confundidos com fórmula.
- **A conferência roda fora da tela**, num *Web Worker*. Um arquivo grande pode levar vários segundos, mas a página continua
  respondendo.

## Limites conhecidos

- Lê CSV, e não `.xlsx`. No Excel, use "Salvar como CSV UTF-8". O limite é de 20 MB.
- O dígito verificador mostra que o CPF é possível, e não que ele existe ou é daquela pessoa.
- Repetição é comparada sem contar espaços, maiúsculas e formato. Nome com grafia diferente, como Souza e Sousa, não é
  reconhecido como igual.
- Se houver duas colunas de CPF, só a primeira entra na busca por repetidos.
- Os CPFs do exemplo são calculados por sorteio, e os telefones seguem um padrão inventado. Nenhum veio de pessoa real.

## Pastas

```
src/       leitura do arquivo, conferência de cada campo e regras
pagina/    tela
test/      gabarito e casos de cada tipo
```
