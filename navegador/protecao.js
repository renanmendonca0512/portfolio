// Cabeçalhos e limite de pedidos protegem um servidor que recebe gente de fora. Na versão
// online não há servidor nem outra pessoa, então os dois só deixam passar.
const passar = () => (req, res, next) => next();
export default passar;
export const rateLimit = passar;
