import { api } from './api.js';
import { el, janela } from './elementos.js';
import { telaConsultor } from './telas/consultor.js';
import { telaGestor } from './telas/gestor.js';
import { formularioDeSenha } from './telas/senha.js';

const INTERVALO = 5_000;
const tela = document.querySelector('#tela');
const aviso = document.querySelector('#aviso');

document.querySelector('#sair').onclick = async () => {
  await api('sair', { metodo: 'POST' }).catch(() => {});
  location.replace('/entrar.html');
};

const eu = await api('eu');
document.querySelector('#quem').textContent = eu.nome;
const botaoSenha = document.querySelector('#senha');
botaoSenha.onclick = () => {
  const fechar = janela('Trocar a senha', formularioDeSenha({ cancelar: () => fechar() }));
};
if (eu.provisoria) {
  botaoSenha.hidden = true;
  tela.append(
    el('h1', {}, 'Crie a sua senha'),
    el('p', { className: 'apoio' }, 'A que você recebeu é provisória. Depois da troca, entre de novo com a nova.'),
    formularioDeSenha());
  await new Promise(() => {}); // a página segue só depois do novo acesso
}

const { rota, desenhar } = eu.perfil === 'gestor' ? telaGestor(agir) : telaConsultor(agir);

let anterior = null;
async function atualizar() {
  const dados = await api(rota);
  // Sem novidade, não redesenha: o foco e o que está aberto ficam como estão.
  const texto = JSON.stringify(dados);
  if (texto === anterior) return;
  anterior = texto;
  const foco = document.activeElement?.dataset?.foco;
  desenhar(tela, dados);
  if (foco) tela.querySelector(`[data-foco="${foco}"]`)?.focus();
}

async function agir(pedido) {
  aviso.textContent = '';
  try {
    await pedido();
  } catch (erro) {
    aviso.textContent = erro.message;
    anterior = null; // a tela pode estar mostrando algo que já mudou
  }
  await atualizar().catch((erro) => { aviso.textContent = erro.message; });
}

tela.append(el('p', { className: 'apoio' }, 'Carregando...'));
for (;;) {
  try {
    await atualizar();
    if (aviso.dataset.conexao) {
      aviso.textContent = '';
      delete aviso.dataset.conexao;
    }
  } catch (erro) {
    aviso.textContent = erro.message;
    aviso.dataset.conexao = 'sim';
  }
  await new Promise((pronto) => setTimeout(pronto, INTERVALO));
}
