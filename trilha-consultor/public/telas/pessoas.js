import { api } from '../api.js';
import { botao, campo, data, el, janela } from '../elementos.js';

const PERFIS = { consultor: 'Consultor', gestor: 'Gestor', admin: 'Admin' };

export async function telaPessoas({ eu }) {
  const corpo = el('tbody');
  const aviso = el('p', { className: 'erro', role: 'alert' });
  const unidades = el('datalist', { id: 'unidades' });

  async function carregar() {
    const dados = await api('admin/pessoas');
    unidades.replaceChildren(...dados.unidades.map((nome) => el('option', { value: nome })));
    corpo.replaceChildren(...dados.pessoas.map(linha));
  }

  const linha = (p) => el('tr', { className: p.saiu_em ? 'vazio' : '' },
    el('td', {}, p.nome, el('small', {}, p.email)),
    el('td', {}, PERFIS[p.perfil]),
    el('td', {}, p.unidade ?? '-'),
    el('td', {}, p.saiu_em ? `Saiu em ${data(p.saiu_em)}` : 'Ativo'),
    el('td', {}, el('span', { className: 'botoes' },
      botao('Editar', () => abrirFormulario(p, eu, carregar)),
      !p.saiu_em && botao('Nova senha', () => novaSenha(p)))));

  async function novaSenha(p) {
    if (!confirm(`Gerar uma senha nova para ${p.nome}? A atual deixa de valer na hora.`)) return;
    aviso.textContent = '';
    try {
      mostrarSenha(await api(`admin/pessoas/${p.id}/senha`, { metodo: 'POST' }));
    } catch (erro) {
      aviso.textContent = erro.message;
    }
  }

  await carregar();
  return el('div', {},
    el('h1', {}, 'Pessoas'),
    el('p', { className: 'acoes' }, botao('Cadastrar pessoa', () => abrirFormulario(null, eu, carregar), 'principal')),
    aviso,
    unidades,
    el('div', { className: 'rolagem' }, el('table', { className: 'pessoas' },
      el('thead', {}, el('tr', {}, ...['Nome', 'Perfil', 'Unidade', 'Situação', ''].map((t) => el('th', { scope: 'col' }, t)))),
      corpo)));
}

function abrirFormulario(p, eu, aoSalvar) {
  const erro = el('p', { className: 'erro', role: 'alert' });
  const salvar = el('button', { className: 'principal' }, p ? 'Salvar' : 'Cadastrar');
  const entrada = (name, props) => el('input', { name, maxLength: 80, ...props });
  const unidade = campo('Unidade', entrada('unidade', { value: p?.unidade ?? '', required: true }));
  unidade.querySelector('input').setAttribute('list', 'unidades');
  const mostrarUnidade = (perfil) => {
    unidade.hidden = perfil === 'admin';
    unidade.querySelector('input').disabled = unidade.hidden;
  };
  const perfil = el('select', { name: 'perfil', onchange: () => mostrarUnidade(perfil.value) },
    ...Object.entries(PERFIS).map(([value, nome]) => el('option', { value }, nome)));
  mostrarUnidade(p?.perfil ?? perfil.value);

  const formulario = el('form', { className: 'formulario' },
    campo('Nome', entrada('nome', { value: p?.nome ?? '', required: true })),
    !p && campo('E-mail', entrada('email', { type: 'email', required: true, maxLength: 200 })),
    !p && campo('Perfil', perfil),
    unidade,
    campo('Entrou em (se for depois do início dos dados de vendas)', entrada('entrou_em', { type: 'date', value: p?.entrou_em ?? '' })),
    p && p.id !== eu.id && campo('Saiu em (encerra o acesso)', entrada('saiu_em', { type: 'date', value: p.saiu_em ?? '' })),
    erro,
    el('div', { className: 'acoes' }, salvar, botao('Cancelar', () => fechar())));
  const fechar = janela(p ? `Editar ${p.nome}` : 'Cadastrar pessoa', formulario);

  formulario.onsubmit = async (evento) => {
    evento.preventDefault();
    salvar.disabled = true;
    try {
      const corpo = Object.fromEntries(new FormData(formulario));
      const criada = await api(p ? `admin/pessoas/${p.id}` : 'admin/pessoas', { metodo: p ? 'PUT' : 'POST', corpo });
      fechar();
      if (!p) mostrarSenha(criada);
      await aoSalvar();
    } catch (falha) {
      erro.textContent = falha.message;
      salvar.disabled = false;
    }
  };
}

function mostrarSenha({ email, senha }) {
  const fechar = janela('Senha provisória',
    el('p', {}, `Entregue esta senha a ${email}. No primeiro acesso, a pessoa cria a dela.`),
    el('p', { className: 'senha' }, el('code', {}, senha)),
    el('p', { className: 'apoio' }, 'Ela só aparece agora. Se for perdida, gere outra.'),
    el('div', { className: 'acoes' }, botao('Já anotei', () => fechar(), 'principal')));
}
