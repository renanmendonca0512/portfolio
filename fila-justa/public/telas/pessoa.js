import { api } from '../api.js';
import { DIAS, SEGMENTOS, botao, campo, el, janela } from '../elementos.js';

const NOVA = { nome: '', limite: 10, segmentos: [], dias: [1, 2, 3, 4, 5], entra: '09:00', sai: '18:00' };

const caixas = (titulo, name, opcoes, marcadas) => el('fieldset', {},
  el('legend', {}, titulo),
  ...opcoes.map(([value, texto]) => el('label', { className: 'caixa' },
    el('input', { type: 'checkbox', name, value, checked: marcadas.includes(value) }), texto)));

// Sem `pessoa`, cadastra. Com ela, edita.
export function abrirPessoa(pessoa, aoSalvar) {
  const c = pessoa ?? NOVA;
  const erro = el('p', { className: 'erro', role: 'alert' });
  const salvar = el('button', { className: 'principal' }, pessoa ? 'Salvar' : 'Cadastrar');
  const entrada = (type, name, value, outros) => el('input', { type, name, value, required: true, ...outros });
  const formulario = el('form', { className: 'formulario' },
    campo('Nome', entrada('text', 'nome', c.nome, { maxLength: 80 })),
    !pessoa && campo('E-mail', entrada('email', 'email', '', { maxLength: 200 })),
    caixas('Segmentos', 'segmentos', Object.entries(SEGMENTOS), c.segmentos),
    caixas('Dias de trabalho', 'dias', DIAS.map((dia, i) => [i, dia]), c.dias),
    el('div', { className: 'lado-a-lado' },
      campo('Entra', entrada('time', 'entra', c.entra)),
      campo('Sai', entrada('time', 'sai', c.sai)),
      campo('Limite de leads', entrada('number', 'limite', c.limite, { min: 1, max: 200 }))),
    erro,
    el('div', { className: 'acoes' }, salvar, botao('Cancelar', () => fechar())));
  const fechar = janela(pessoa ? `Editar ${pessoa.nome}` : 'Cadastrar consultor', formulario);

  formulario.onsubmit = async (evento) => {
    evento.preventDefault();
    const dados = new FormData(formulario);
    const corpo = {
      ...Object.fromEntries(['nome', 'email', 'entra', 'sai'].filter((n) => dados.has(n)).map((n) => [n, dados.get(n)])),
      limite: Number(dados.get('limite')),
      segmentos: dados.getAll('segmentos'),
      dias: dados.getAll('dias').map(Number),
    };
    salvar.disabled = true;
    try {
      const criada = await api(pessoa ? `consultores/${pessoa.id}` : 'consultores', { metodo: pessoa ? 'PUT' : 'POST', corpo });
      fechar();
      if (!pessoa) mostrarSenha(criada);
      aoSalvar();
    } catch (falha) {
      erro.textContent = falha.message;
      salvar.disabled = false;
    }
  };
}

export function mostrarSenha({ email, senha }) {
  const fechar = janela('Senha provisória',
    el('p', {}, `Entregue esta senha a ${email}. No primeiro acesso, a pessoa cria a dela.`),
    el('p', { className: 'senha' }, el('code', {}, senha)),
    el('p', { className: 'apoio' }, 'Ela só aparece agora. Se for perdida, gere outra.'),
    el('div', { className: 'acoes' }, botao('Já anotei', () => fechar(), 'principal')));
}
