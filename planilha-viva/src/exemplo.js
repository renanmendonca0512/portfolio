// Equipe inventada. A situação e a comissão saem das três regras do topo.
const EQUIPE = [['Ana', 7, 120_000], ['Bruno', 4, 180_000], ['Carla', 11, 90_000], ['Davi', 3, 250_000], ['Elisa', 9, 100_000], ['Fábio', 5, 150_000]];
const CABECALHO = ['Consultor', 'Cotas', 'Carta', 'Vendido', '% da meta', 'Situação', 'Comissão'];

export function exemplo() {
  const celulas = {
    A1: 'Meta por pessoa', B1: '800000', A2: 'Comissão', B2: '1%', A3: 'Bônus da meta', B3: '0,2%',
    A12: 'Total', B12: '=SOMA(B6:B11)', D12: '=SOMA(D6:D11)', G12: '=SOMA(G6:G11)',
    A13: 'Média', B13: '=ARRED(MÉDIA(B6:B11);1)', D13: '=MÉDIA(D6:D11)', G13: '=MÉDIA(G6:G11)',
    A15: 'Bateram a meta', B15: '=CONT.SE(F6:F11;"bateu")',
    A16: 'Procurar', B16: 'Carla', C16: '=SEERRO(PROCV(B16;A6:G11;7);"não achei")',
  };
  CABECALHO.forEach((titulo, i) => { celulas[`${'ABCDEFG'[i]}5`] = titulo; });
  EQUIPE.forEach(([nome, cotas, carta], i) => {
    const l = i + 6;
    Object.assign(celulas, {
      [`A${l}`]: nome, [`B${l}`]: String(cotas), [`C${l}`]: String(carta),
      [`D${l}`]: `=B${l}*C${l}`,
      [`E${l}`]: `=ARRED(D${l}/$B$1*100;1)`,
      [`F${l}`]: `=SE(D${l}>=$B$1;"bateu";"falta")`,
      [`G${l}`]: `=D${l}*($B$2+SE(F${l}="bateu";$B$3;0))`,
    });
  });
  return celulas;
}
