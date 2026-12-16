const $ = (seletor) => document.querySelector(seletor);

const MODELO = [
  'contrato;consultor;unidade;segmento;credito;vendida_em;cancelada_em;vence_1;paga_1;vence_2;paga_2;vence_3;paga_3',
  'CT-1;Ana Souza;Centro;Imóvel;250.000,00;10/01/2026;;10/01/2026;10/01/2026;10/02/2026;09/02/2026;10/03/2026;20/03/2026',
  'CT-2;Bento Lima;Norte;Auto;80.000,00;15/01/2026;02/04/2026;15/01/2026;15/01/2026;15/02/2026;;;',
].join('\r\n');

// O Excel em português ainda salva CSV em Windows-1252 quando não se escolhe "CSV UTF-8".
function decodificar(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('Este é um arquivo do Excel (.xlsx). Salve como CSV e envie de novo.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function ligarImportacao(fonte, aoTrocar) {
  const janela = $('#janela-importar'), formulario = $('#importar'), recado = $('#importar-recado');
  const enviar = formulario.querySelector('.principal');
  $('#abrir-importar').onclick = () => {
    recado.textContent = '';
    janela.showModal();
  };
  $('#importar-cancelar').onclick = () => janela.close();
  $('#importar-online').hidden = !fonte.exemplo;
  $('#modelo').onclick = (evento) => {
    evento.currentTarget.href = URL.createObjectURL(new Blob([`﻿${MODELO}\r\n`], { type: 'text/csv;charset=utf-8' }));
  };

  const trocar = async (fazer) => {
    recado.className = 'apoio recado';
    recado.textContent = 'Importando…';
    enviar.disabled = true;
    try {
      await fazer();
      janela.close();
      await aoTrocar();
    } catch (erro) {
      recado.className = 'erro recado';
      recado.textContent = erro.message;
    } finally {
      enviar.disabled = false;
    }
  };
  formulario.onsubmit = (evento) => {
    evento.preventDefault();
    const dados = new FormData(formulario);
    trocar(async () => fonte.importar({
      texto: decodificar(new Uint8Array(await dados.get('arquivo').arrayBuffer())),
      data_base: dados.get('data_base'),
    }));
  };
  $('#exemplo').onclick = () => trocar(fonte.exemplo);
}
