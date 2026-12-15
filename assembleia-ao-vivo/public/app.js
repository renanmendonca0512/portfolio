import { conectar } from './conexao.js';
import { horaDaRodada, registrar } from './sorteio.js';
import { telaCondutor } from './telas/condutor.js';
import { telaEntrada } from './telas/entrada.js';
import { telaParticipante } from './telas/participante.js';

const tela = document.querySelector('#tela');
const aviso = document.querySelector('#conexao');
const sair = document.querySelector('#sair');

// sessionStorage vale só para esta aba: dá para abrir uma cota em cada uma.
const CHAVE = 'assembleia';
let guardado = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null');
let conexao = null;
let atual = null;

function guardar(novo) {
  guardado = novo;
  if (novo) sessionStorage.setItem(CHAVE, JSON.stringify(novo));
  else sessionStorage.removeItem(CHAVE);
}

function trocarTela(no) {
  tela.replaceChildren(no);
  tela.focus({ preventScroll: true });
}

function mostrarEntrada(erro = '') {
  conexao?.encerrar();
  atual?.fechar();
  conexao = atual = null;
  guardar(null);
  sair.hidden = true;
  aviso.textContent = '';
  trocarTela(telaEntrada({ erro, entrar: (credencial, codigos) => entrar({ credencial, codigos }) }));
}

function entrar(dados) {
  guardar(dados);
  sair.hidden = false;
  aviso.textContent = 'Conectando...';
  conexao = conectar(dados.credencial, {
    aoMudar: (ligada) => { aviso.textContent = ligada ? '' : 'Sem conexão. Tentando de novo...'; },
    aoRecusar: () => mostrarEntrada('Código não encontrado. Confira as letras e tente de novo.'),
    aoReceber(mensagem) {
      if (mensagem.tipo === 'erro') {
        atual?.erro(mensagem.mensagem);
        return;
      }
      anotar(mensagem);
      if (!atual) {
        const enviar = (m) => conexao.enviar(m) || atual.erro('Sem conexão. Espere voltar e tente de novo.');
        atual = mensagem.cota === null ? telaCondutor(enviar, guardado.codigos) : telaParticipante(enviar);
        trocarTela(atual.no);
      }
      atual.atualizar(mensagem, guardado);
    },
  });
}

// O que vale para a conferência é o que foi visto antes do resultado. Da rodada e dos lances,
// fica o primeiro recebido: se o servidor mudar depois, a conferência acusa.
function anotar({ fase, rodada, lances, meu_lance: lance, cota }) {
  if (fase === 'espera' || fase === 'encerrada') return;
  const antesDoNumero = fase === 'apurando' && Date.now() / 1_000 < horaDaRodada(rodada);
  guardar({
    ...guardado,
    rodada: guardado.rodada ?? rodada,
    registro: guardado.registro ?? (antesDoNumero ? registrar(lances) : undefined),
    ...(cota !== null && { lance }),
  });
}

sair.onclick = () => mostrarEntrada();
if (guardado) entrar(guardado);
else mostrarEntrada();
