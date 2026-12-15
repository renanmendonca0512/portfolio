// Erro que pode ser mostrado para a pessoa.
export class ErroDeRegra extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem);
    this.status = status;
  }
}
