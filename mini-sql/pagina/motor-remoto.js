// Conversa com o trabalhador.js por mensagens, como se fossem chamadas comuns.
// Guarda o texto dos arquivos para recarregar tudo depois de um cancelamento.
export class MotorRemoto {
  #arquivos = new Map();
  #esperando = new Map();
  #proximo = 1;
  #trabalhador;

  constructor() {
    this.#iniciar();
  }

  async carregar(nome, texto) {
    const tabela = await this.#pedir('carregar', { nome, texto });
    this.#arquivos.set(nome, texto);
    return tabela;
  }

  executar(sql) {
    return this.#pedir('executar', { sql });
  }

  exportar() {
    return this.#pedir('exportar');
  }

  cancelar() {
    this.#trabalhador.terminate();
    for (const { recusar } of this.#esperando.values()) recusar({ mensagem: 'Consulta cancelada.' });
    this.#esperando.clear();
    this.#iniciar();
    for (const [nome, texto] of this.#arquivos) this.#pedir('carregar', { nome, texto });
  }

  #iniciar() {
    this.#trabalhador = new Worker(new URL('./trabalhador.js', import.meta.url), { type: 'module' });
    this.#trabalhador.addEventListener('message', ({ data: { id, resposta, erro } }) => {
      const { aceitar, recusar } = this.#esperando.get(id);
      this.#esperando.delete(id);
      if (erro) recusar(erro);
      else aceitar(resposta);
    });
  }

  #pedir(acao, dados = {}) {
    const id = this.#proximo++;
    return new Promise((aceitar, recusar) => {
      this.#esperando.set(id, { aceitar, recusar });
      this.#trabalhador.postMessage({ id, acao, ...dados });
    });
  }
}
