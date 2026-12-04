// Gerador de Pix "copia e cola" (BR Code estático), sem nenhum provedor externo.
// Mesma lógica do app/Services/Pix.php da versão Laravel.

const bytes = (s) => new TextEncoder().encode(s);

function campo(id, valor) {
  return id + String(bytes(valor).length).padStart(2, '0') + valor;
}

function limpar(texto) {
  const t = String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // tira acentos
    .replace(/[^A-Za-z0-9 ]/g, '')
    .toUpperCase()
    .trim();
  return t !== '' ? t : 'NA';
}

export function crc16(texto) {
  let crc = 0xffff;
  for (const b of bytes(texto)) {
    crc ^= b << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function pixPayload({ chave, nome, cidade, valor = null, txid = null }) {
  chave = String(chave ?? '').trim();
  let id = txid ? String(txid).replace(/[^A-Za-z0-9]/g, '').slice(0, 25) : '';
  if (id === '') id = '***';

  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave);

  let payload = campo('00', '01')
    + campo('01', '11')
    + campo('26', conta)
    + campo('52', '0000')
    + campo('53', '986');

  if (valor !== null && Number(valor) > 0) {
    payload += campo('54', Number(valor).toFixed(2));
  }

  payload += campo('58', 'BR')
    + campo('59', limpar(nome).slice(0, 25))
    + campo('60', limpar(cidade).slice(0, 15))
    + campo('62', campo('05', id))
    + '6304';

  return payload + crc16(payload);
}
