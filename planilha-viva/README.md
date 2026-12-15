# Planilha Viva

Uma planilha no navegador, com fórmulas em português: `=SOMA(A1:A5)*2`, ponto e vírgula entre os valores e
vírgula nos decimais. Ao mudar uma célula, **só o que depende dela é recalculado**, e a tela mostra quem depende
de quem. Sem bibliotecas e sem `eval`.

## Como rodar

Precisa do Node.js 22 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:4370. `npm test` roda os testes.

## O que experimentar

- Mude a meta em `B1` e veja no rodapé quantas fórmulas foram refeitas. Depois mude uma carta: são menos.
- Escolha `D6`. Em azul, o que ela usa. Em laranja, o que usa ela.
- Escreva `=B12` em `B6`. Aparece `#CICLO!` em quem está na volta. Ctrl+Z desfaz.
- Copie `D6` e cole em outra linha: as referências se ajustam. As presas com `$` ficam.
- Copie um pedaço e cole no Excel, ou o contrário.

## Como funciona

1. **`lexico.js`** separa o texto em pedaços: número, texto, referência, nome e símbolo.
2. **`sintatico.js`** monta uma árvore por descida recursiva, uma função para cada precedência.
3. **`planilha.js`** guarda, para cada célula, quem ela usa e quem a usa. Numa mudança, junta tudo o que depende
   dela e calcula na ordem certa, uma vez cada.
4. **`calcular.js`** percorre a árvore. Erro é um valor, que passa de célula em célula até alguém tratar com `SEERRO`.

## Decisões

- **Ciclo é achado com o algoritmo de Tarjan.** A primeira versão usava uma ordenação mais simples, que marcava
  como ciclo uma célula que só ficava entre dois ciclos, dependendo da ordem das edições. Um teste sorteado achou
  o defeito: ele faz 300 edições e, a cada uma, compara com uma planilha calculada inteira de uma vez.
- **`SE` e `SEERRO` recebem os argumentos sem calcular.** Por isso `=SE(A1=0;0;10/A1)` não dá erro quando `A1` é zero.
- **`PROCV` só faz busca exata.** No Excel, esquecer o último argumento liga a busca aproximada, que erra em silêncio
  se a tabela não estiver em ordem. Pedir a aproximada aqui dá `#VALOR!`.
- **`CONT.SE(A1:A50;"Ana*")` funciona como no Excel.** `*`, `?` e `~` valem em `CONT.SE`, `SOMASE`, `CONT.SES`, `SOMASES`,
  `PROCV` e `CORRESP`. A comparação não usa expressão regular, que poderia travar a página com um padrão feito para isso.
- **`ARRED(1,005;2)` dá 1,01.** Multiplicar por 100 e arredondar daria 1, por causa da forma como o computador guarda decimais.
- **Um campo de texto de verdade fica sobre a célula atual.** Acento, teclado do celular e leitor de tela funcionam sem
  tratamento especial.
- **Fora da edição, Tab sai da grade**, e não vai para a célula ao lado. Quem só usa o teclado precisa chegar aos botões.

## Segurança

Uma fórmula nunca vira código: nomes que não estão na tabela de funções dão `#NOME?`, inclusive `constructor` e
`eval`. Tamanho e profundidade têm limite, para uma fórmula maliciosa não travar a página. A página proíbe script
de fora e tudo fica guardado só no próprio navegador.

## Limites conhecidos

- São 26 colunas, 60 linhas e 32 funções. Não há datas, formatação, gráficos nem arquivo `.xlsx`.
- `2^3^2` dá 64 e `-2^2` dá 4, como no Excel. Outras linguagens dão 512 e -4.
- Ao mover células para cima de outras, quem apontava para as cobertas passa a ver o conteúdo novo. O Excel daria `#REF!`.
- Um intervalo só acompanha células movidas se for movido inteiro.

## Pastas

```
src/       leitura de fórmulas, funções, dependências, copiar e colar
pagina/    tela
test/      fórmulas com resultado conhecido, recálculo e colagem
```
