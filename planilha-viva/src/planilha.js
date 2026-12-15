import { calcular } from './calcular.js';
import { ErroDeFormula } from './lexico.js';
import { montar } from './sintatico.js';
import { CICLO, ErroDeCelula, lerNumero } from './valores.js';

const NENHUMA = new Set();
const MAXIMO_DE_PASSOS = 200;

export class Planilha {
  #celulas = new Map(); // nome -> { texto, valor, arvore, usadas, problema }
  #dependentes = new Map(); // nome -> células cuja fórmula usa esta
  #passos = [];
  #refeitos = [];

  texto = (nome) => this.#celulas.get(nome)?.texto ?? '';
  valor = (nome) => this.#celulas.get(nome)?.valor ?? null;
  // Por que a fórmula não foi entendida, com a posição do erro.
  problema = (nome) => this.#celulas.get(nome)?.problema ?? null;
  usadas = (nome) => this.#celulas.get(nome)?.usadas ?? NENHUMA;
  dependentes = (nome) => this.#dependentes.get(nome) ?? NENHUMA;
  textos = () => Object.fromEntries([...this.#celulas].map(([nome, c]) => [nome, c.texto]));
  get quantasFormulas() { return [...this.#celulas.values()].filter((c) => c.arvore).length; }
  get podeDesfazer() { return this.#passos.length > 0; }
  get podeRefazer() { return this.#refeitos.length > 0; }

  // Recebe { A1: '10', B1: '=A1*2' } e devolve a lista das células recalculadas, na ordem.
  // Um conjunto de mudanças é um passo só para desfazer, mesmo que sejam cem células.
  editar(mudancas) {
    const nomes = Object.keys(mudancas).filter((n) => mudancas[n] !== this.texto(n));
    if (!nomes.length) return [];
    const so = (pegar) => Object.fromEntries(nomes.map((n) => [n, pegar(n)]));
    this.#passos.push({ antes: so(this.texto), depois: so((n) => mudancas[n]) });
    if (this.#passos.length > MAXIMO_DE_PASSOS) this.#passos.shift();
    this.#refeitos = [];
    return this.#aplicar(this.#passos.at(-1).depois);
  }

  desfazer = () => this.#andar(this.#passos, this.#refeitos, 'antes');
  refazer = () => this.#andar(this.#refeitos, this.#passos, 'depois');

  // Abrir uma planilha não é uma edição que se desfaça.
  esquecerPassos() {
    this.#passos = [];
    this.#refeitos = [];
  }

  #andar(de, para, lado) {
    const passo = de.pop();
    if (!passo) return [];
    para.push(passo);
    return this.#aplicar(passo[lado]);
  }

  #aplicar(mudancas) {
    for (const [nome, texto] of Object.entries(mudancas)) this.#guardar(nome, texto);
    const ordem = this.#ordenar(this.#afetadas(Object.keys(mudancas)));
    for (const { nome, emCiclo } of ordem) {
      const celula = this.#celulas.get(nome);
      if (celula?.arvore) celula.valor = emCiclo ? CICLO : calcular(celula.arvore, this.valor);
    }
    return ordem.map((o) => o.nome);
  }

  #guardar(nome, texto) {
    for (const usada of this.usadas(nome)) {
      const lista = this.#dependentes.get(usada);
      lista.delete(nome);
      if (!lista.size) this.#dependentes.delete(usada);
    }
    if (texto === '') {
      this.#celulas.delete(nome);
      return;
    }
    const celula = interpretar(texto);
    this.#celulas.set(nome, celula);
    for (const usada of celula.usadas) {
      if (!this.#dependentes.has(usada)) this.#dependentes.set(usada, new Set());
      this.#dependentes.get(usada).add(nome);
    }
  }

  // As que mudaram e tudo o que depende delas, direta ou indiretamente.
  #afetadas(nomes) {
    const todas = new Set(nomes);
    // O conjunto cresce durante o percurso, e o for...of alcança os que entram.
    for (const nome of todas) for (const d of this.dependentes(nome)) todas.add(d);
    return todas;
  }

  // Ordem em que cada célula vem depois das que ela usa, e quem está num ciclo.
  //
  // É o algoritmo de Tarjan: ele separa os grupos de células que dependem umas das outras
  // em volta completa e entrega cada grupo depois dos que ele usa. Grupo de uma célula só
  // não é ciclo, a não ser que ela use a si mesma. Quem apenas depende de um ciclo fica de
  // fora e é calculado: =SEERRO(A1;0) tem resposta mesmo com A1 em ciclo.
  //
  // Com pilha própria, e não recursão, para aguentar cadeias longas.
  #ordenar(afetadas) {
    const ordem = [], visita = new Map(), menor = new Map(), abertas = [], naoFechadas = new Set();
    const entrar = (nome) => {
      visita.set(nome, visita.size);
      menor.set(nome, visita.get(nome));
      abertas.push(nome);
      naoFechadas.add(nome);
      return { nome, usadas: this.usadas(nome).values() };
    };
    for (const inicio of afetadas) {
      if (visita.has(inicio)) continue;
      const caminho = [entrar(inicio)];
      while (caminho.length) {
        const { nome, usadas } = caminho.at(-1);
        const { value: usada, done } = usadas.next();
        if (!done) {
          if (!afetadas.has(usada)) continue;
          if (!visita.has(usada)) caminho.push(entrar(usada));
          else if (naoFechadas.has(usada)) menor.set(nome, Math.min(menor.get(nome), visita.get(usada)));
          continue;
        }
        caminho.pop();
        const anterior = caminho.at(-1)?.nome;
        if (anterior) menor.set(anterior, Math.min(menor.get(anterior), menor.get(nome)));
        if (menor.get(nome) !== visita.get(nome)) continue;
        const grupo = abertas.splice(abertas.lastIndexOf(nome));
        const emCiclo = grupo.length > 1 || this.usadas(nome).has(nome);
        for (const membro of grupo) {
          naoFechadas.delete(membro);
          ordem.push({ nome: membro, emCiclo });
        }
      }
    }
    return ordem;
  }
}

function interpretar(texto) {
  if (texto.startsWith("'")) return { texto, valor: texto.slice(1), usadas: NENHUMA };
  if (!texto.startsWith('=') || texto === '=') {
    const maiusculo = texto.trim().toUpperCase();
    const logico = { VERDADEIRO: true, FALSO: false }[maiusculo];
    return { texto, valor: logico ?? lerNumero(texto) ?? texto, usadas: NENHUMA };
  }
  try {
    const { arvore, usadas } = montar(texto.slice(1));
    return { texto, valor: null, arvore, usadas };
  } catch (erro) {
    if (!(erro instanceof ErroDeFormula)) throw erro;
    // O +1 conta o sinal de igual, que o leitor de fórmulas não recebe.
    return { texto, valor: new ErroDeCelula('#ERRO!'), usadas: NENHUMA, problema: { mensagem: erro.message, posicao: erro.posicao + 1 } };
  }
}

