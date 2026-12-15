// Segredo e senha de demonstração só funcionam fora de produção. Em produção, faltar um
// deles impede o programa de abrir: melhor parar do que abrir com uma senha pública.
export function configuracao(env = process.env) {
  const producao = env.NODE_ENV === 'production';
  const minutos = Number(env.MINUTOS_PARA_ACEITAR || 5);
  if (!(minutos > 0 && minutos <= 1_440)) throw new Error('MINUTOS_PARA_ACEITAR deve ficar entre 0 e 1440.');
  const diasDeGuarda = Number(env.DIAS_DE_GUARDA || 180);
  if (!(Number.isInteger(diasDeGuarda) && diasDeGuarda >= 1 && diasDeGuarda <= 3_650)) throw new Error('DIAS_DE_GUARDA deve ser um inteiro de 1 a 3650.');
  return {
    producao,
    minutos,
    diasDeGuarda,
    porta: Number(env.PORT) || 4360,
    proxies: Number(env.PROXIES) || 0,
    segredo: exigir(env.SEGREDO_DO_WEBHOOK, 'SEGREDO_DO_WEBHOOK', 32, producao, 'segredo-de-demonstracao'),
  };
}

export const senhaDemo = (env = process.env) =>
  exigir(env.SENHA_DEMO, 'SENHA_DEMO', 12, env.NODE_ENV === 'production', 'fila-demo');

function exigir(valor, nome, minimo, producao, padrao) {
  if (!producao) return valor || padrao;
  if (!valor || valor.length < minimo) throw new Error(`Em produção, defina ${nome} com ${minimo} letras ou mais.`);
  return valor;
}
