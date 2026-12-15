// Erro que a pessoa consegue corrigir. `pos` é onde está, contando do início do texto.
export class ErroSql extends Error {
  constructor(mensagem, pos = null) {
    super(mensagem);
    this.name = 'ErroSql';
    this.pos = pos;
  }
}

// Mostra a linha do erro com um ^ embaixo do ponto exato.
export function apontar(sql, pos) {
  const antes = sql.slice(0, pos).split('\n');
  const linha = sql.split('\n')[antes.length - 1];
  const coluna = antes.at(-1).length;
  return { linha: antes.length, coluna: coluna + 1, trecho: `${linha}\n${' '.repeat(coluna)}^` };
}
