# Fila Justa

Recebe leads por webhook e decide para qual consultor cada um vai. A regra é fixa e pública, e **toda decisão fica
registrada com o motivo**: por que foi para aquela pessoa e por que não foi para cada uma das outras.

Node.js, SQLite e JavaScript puro na tela. Pessoas e leads são fictícios.

**[Abrir a versão online](https://renanmendonca0512.github.io/portfolio/fila-justa/)**: o mesmo código do servidor roda dentro do navegador, com um banco só seu, que some ao
fechar a aba. Nela, a criptografia das senhas é mais leve e não há limite de tentativas, porque não há outra pessoa usando.

## Como rodar

Precisa do Node.js 22.13 ou mais novo. O SQLite já vem com ele.

```
npm install
npm run popular
npm start
```

Abra http://localhost:4360. Em outro terminal, `npm run simular -- 10` envia dez leads assinados, como faria um site ou
anúncio. A senha de demonstração é `fila-demo`.

| E-mail | Perfil | O que faz |
|---|---|---|
| `gestor@exemplo.test` | Gestor | Vê a fila e o motivo de cada escolha, cadastra a equipe, atribui direto e apaga dados de clientes |
| `consultor@exemplo.test` | Consultora | Aceita, passa adiante e encerra os próprios leads |

`npm test` roda os testes.

## A regra

**Quem pode receber:** está ativo, atende o segmento, está no horário e com tempo de responder antes de ir embora, tem
vaga e não recusou este lead.

**Entre esses, quem recebe:**

1. quem ainda não deixou este mesmo lead vencer;
2. quem já atendeu este telefone, ou está com outro pedido dele, para o cliente não falar com duas pessoas;
3. quem ficaria com a menor carga, contando já com ele: `(leads abertos + 1) ÷ limite`;
4. quem está há mais tempo sem receber.

O `+ 1` é o que torna a divisão proporcional. Com limites de 5, 10 e 25, quarenta leads terminam exatamente em 5, 10 e
25, e no caminho ninguém recebe menos do que a sua parte. É o método D'Hondt, usado para dividir cadeiras em eleições.

Sem resposta em 5 minutos, o lead passa para o próximo. Quem não responde ao mesmo lead duas vezes deixa de recebê-lo. Se
não sobrar ninguém, ele espera e aparece no alto da tela do gestor.

A regra está inteira em `src/regra.js`, sem banco e sem relógio próprio. Com a mesma equipe e a mesma hora, a resposta é
sempre a mesma.

## Como enviar um lead

```
POST /webhook/leads
X-Assinatura: t=<segundos desde 1970>,v1=<HMAC-SHA256 de "t.corpo", em hexadecimal>

{"codigo":"abc-1","nome":"Maria Teste","telefone":"(11) 90000-0123","segmento":"auto","origem":"Site"}
```

O `codigo` identifica o lead para quem envia. Se o envio for repetido, o mesmo lead não entra duas vezes, e a resposta diz
`"repetido": true`. Há um exemplo pronto em `src/exemplo.js`.

## Pessoas e dados

- **Cadastro:** a senha inicial é sorteada, aparece uma vez para o gestor e só serve para criar a definitiva.
- **Saída de alguém:** o gestor pausa a pessoa, gera uma senha nova, que encerra o acesso na hora, e passa os clientes dela
  para outra.
- **Prazo de guarda:** 180 dias depois do encerramento, o nome e o telefone são apagados. O lead continua nas contas da
  equipe, sem identificar ninguém. O prazo muda em `DIAS_DE_GUARDA`.
- **Pedido do cliente:** um botão apaga os dados de todos os leads daquele telefone.

## Segurança

| Risco | O que foi feito |
|---|---|
| Lead falso | Assinatura HMAC sobre o horário e o corpo, comparada em tempo constante |
| Pedido capturado e reenviado | Vale por 5 minutos. Dentro do prazo, o código do lead barra a repetição |
| Dois pedidos ao mesmo tempo | Cada mudança é uma transação que já começa travando a escrita |
| Consultor juntar contatos e passar adiante | Nome e telefone só aparecem depois de aceitar |
| Um perfil acessar o que é de outro | Permissão conferida no servidor; um teste percorre as rotas com cada perfil |
| Abrir em produção com senha de demonstração | O programa não inicia sem segredo e senha próprios |
| Acesso pela rede com a senha de demonstração | Fora de produção, só o próprio computador acessa |
| XSS, CSRF e força bruta | Texto nunca vira HTML, CSP, cookie `SameSite=Strict`, origem conferida e limite de tentativas |

## Limites conhecidos

- A carga conta só os leads abertos. Quem encerra rápido recebe mais, e o sistema não sabe se foi eficiência ou descarte. A
  coluna "Encerrados" mostra quem está fora do padrão; para decidir sozinho, faltaria registrar o resultado da venda.
- Feriados e férias não são considerados. O gestor pausa a pessoa.
- Os avisos aparecem só na página aberta. Não há envio por e-mail nem WhatsApp.
- O gestor é criado só pelo script. A tela cadastra consultores.
- O prazo de 180 dias é um ponto de partida. No uso real, quem define é o responsável pelos dados da empresa.

## Pastas

```
sql/       tabelas e a foto da equipe usada na decisão
src/       regra, fila, equipe, webhook e acesso
online/    versão para o navegador (usa a pasta navegador, na raiz)
public/    telas do gestor e do consultor
scripts/   equipe fictícia e envio de leads
test/      regra da fila e acesso
```
