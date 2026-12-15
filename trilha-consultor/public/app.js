import { api } from './api.js';
import { el, janela } from './elementos.js';
import { telaEditar, telaEdicao } from './telas/edicao.js';
import { telaEquipe } from './telas/equipe.js';
import { telaPessoas } from './telas/pessoas.js';
import { telaResultado } from './telas/resultado.js';
import { formularioDeSenha } from './telas/senha.js';
import { telaTrilha, telaTrilhas } from './telas/trilhas.js';
import { telaVendas } from './telas/vendas.js';

const ROTAS = [
  { padrao: /^#\/trilhas$/, tela: telaTrilhas, menu: 'Trilhas', perfis: ['consultor'] },
  { padrao: /^#\/trilhas\/(\d+)$/, tela: telaTrilha, perfis: ['consultor'] },
  { padrao: /^#\/equipe$/, tela: telaEquipe, menu: 'Equipe', perfis: ['gestor', 'admin'] },
  { padrao: /^#\/resultado$/, tela: telaResultado, menu: 'Resultado', perfis: ['admin'] },
  { padrao: /^#\/edicao$/, tela: telaEdicao, menu: 'Conteúdo', perfis: ['admin'] },
  { padrao: /^#\/edicao\/(nova|\d+)$/, tela: telaEditar, perfis: ['admin'] },
  { padrao: /^#\/pessoas$/, tela: telaPessoas, menu: 'Pessoas', perfis: ['admin'] },
  { padrao: /^#\/vendas$/, tela: telaVendas, menu: 'Vendas', perfis: ['admin'] },
];

const tela = document.querySelector('#tela');
const eu = await api('eu');
const liberadas = ROTAS.filter((r) => r.perfis.includes(eu.perfil));
const itens = liberadas.filter((r) => r.menu).map((r) => ({ ...r, href: r.padrao.source.replace(/[\\^$]/g, '') }));

document.querySelector('#quem').textContent = [eu.nome, eu.unidade].filter(Boolean).join(' · ');
document.querySelector('#menu').append(...itens.map((r) => el('a', { href: r.href }, r.menu)));
document.querySelector('#sair').addEventListener('click', async () => {
  await api('sair', { metodo: 'POST' });
  location.replace('/entrar.html');
});

const botaoSenha = document.querySelector('#senha');
botaoSenha.addEventListener('click', () => {
  const fechar = janela('Trocar a senha', formularioDeSenha({ cancelar: () => fechar() }));
});
if (eu.provisoria) {
  botaoSenha.hidden = true;
  document.querySelector('#menu').hidden = true;
  tela.append(el('div', {},
    el('h1', {}, 'Crie a sua senha'),
    el('p', { className: 'apoio' }, 'A que você recebeu é provisória. Depois da troca, entre de novo com a nova.'),
    formularioDeSenha()));
  await new Promise(() => {}); // a página segue só depois do novo acesso
}

// Uma tela pode definir `podeSair` para proteger o que ainda não foi salvo.
const contexto = { eu, podeSair: null };
let endereco = null;
let vez = 0;

async function abrir() {
  if (location.hash === endereco) return;
  if (contexto.podeSair && !contexto.podeSair()) {
    history.replaceState(null, '', endereco);
    return;
  }
  contexto.podeSair = null;
  const rota = liberadas.find((r) => r.padrao.test(location.hash));
  if (!rota) return location.replace(itens[0].href);

  endereco = location.hash;
  const minhaVez = ++vez;
  for (const link of document.querySelectorAll('#menu a')) {
    link.ariaCurrent = endereco.startsWith(link.hash) ? 'page' : null;
  }
  tela.ariaBusy = 'true';
  let conteudo;
  try {
    conteudo = await rota.tela(contexto, rota.padrao.exec(endereco)[1]);
  } catch (erro) {
    conteudo = el('p', { className: 'erro' }, erro.message);
  }
  if (minhaVez !== vez) return; // já foi para outra tela
  tela.replaceChildren(conteudo);
  tela.ariaBusy = 'false';
  document.title = `${tela.querySelector('h1')?.textContent ?? 'Erro'} · Trilha do Consultor`;
  scrollTo(0, 0);
  tela.focus({ preventScroll: true });
}

addEventListener('hashchange', abrir);
addEventListener('beforeunload', (evento) => {
  if (contexto.podeSair?.temMudanca()) evento.preventDefault();
});
abrir();
