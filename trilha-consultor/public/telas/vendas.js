import { api } from '../api.js';
import { campo, data, el } from '../elementos.js';

const EXEMPLO = 'email;data\nconsultor@exemplo.test;25/03/2026\nconsultor@exemplo.test;02/04/2026';

export async function telaVendas() {
  const situacao = el('p', { className: 'apoio' });
  const recado = el('p', { className: 'recado', role: 'status' });
  const enviar = el('button', { className: 'principal' }, 'Importar');
  const entrada = (name, props) => el('input', { name, required: true, ...props });

  async function carregar() {
    const { cobertura, total } = await api('admin/vendas');
    situacao.textContent = cobertura
      ? `Hoje há ${total.toLocaleString('pt-BR')} vendas, de ${data(cobertura.desde)} a ${data(cobertura.ate)}.`
      : 'Nenhuma venda importada ainda.';
  }

  const formulario = el('form', { className: 'formulario' },
    campo('Arquivo CSV', entrada('arquivo', { type: 'file', accept: '.csv,.txt' })),
    el('div', { className: 'lado-a-lado' },
      campo('O arquivo cobre de', entrada('desde', { type: 'date' })),
      campo('até', entrada('ate', { type: 'date' }))),
    recado,
    el('div', { className: 'acoes' }, enviar));

  formulario.onsubmit = async (evento) => {
    evento.preventDefault();
    const dados = new FormData(formulario);
    recado.className = 'recado';
    recado.textContent = 'Importando...';
    enviar.disabled = true;
    try {
      const { importadas } = await api('admin/vendas', {
        metodo: 'POST',
        corpo: { texto: await dados.get('arquivo').text(), desde: dados.get('desde'), ate: dados.get('ate') },
      });
      recado.textContent = `${importadas.toLocaleString('pt-BR')} vendas importadas.`;
      await carregar();
    } catch (erro) {
      recado.className = 'recado erro';
      recado.textContent = erro.message;
    } finally {
      enviar.disabled = false;
    }
  };

  await carregar();
  return el('div', {},
    el('h1', {}, 'Vendas'),
    situacao,
    formulario,
    el('h2', {}, 'Formato'),
    el('div', { className: 'leitura' },
      el('p', {}, 'Uma linha por venda, com o e-mail do consultor e a data. Outras colunas são ignoradas.'),
      el('pre', {}, EXEMPLO),
      el('p', { className: 'apoio' }, 'As vendas que já existiam no período são trocadas pelas do arquivo. Por isso, importar duas vezes não duplica.')));
}
