-- Pega um lote livre. "skip locked" faz cada trabalhador pular o que outro está pegando
-- neste instante, em vez de esperar por ele.
--
-- Lote reservado com prazo vencido volta para a disputa: quem o segurava caiu.
update lotes
   set situacao = 'reservado',
       reserva = gen_random_uuid(),
       tentativas = tentativas + 1,
       livre_em = clock_timestamp() + make_interval(secs => $2)
 where (arquivo_id, numero) = (
         select arquivo_id, numero
           from lotes
          where arquivo_id = $1
            and situacao in ('pendente', 'reservado')
            and livre_em <= clock_timestamp()
          order by numero
          limit 1
            for update skip locked)
returning numero, reserva, tentativas, conteudo
