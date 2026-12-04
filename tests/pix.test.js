// Teste do gerador Pix: node tests/pix.test.js
import { crc16, pixPayload } from '../js/pix.js';

let falhas = 0;
function confere(nome, esperado, obtido) {
  const ok = esperado === obtido;
  console.log((ok ? 'OK     ' : 'FALHOU ') + nome);
  if (!ok) { falhas++; console.log('   esperado:', esperado, '\n   obtido:  ', obtido); }
}

confere('CRC16 de "123456789"', '29B1', crc16('123456789'));

const p = pixPayload({ chave: 'fulano@exemplo.com', nome: 'Maria José', cidade: 'São Paulo', valor: 12.5, txid: 'COB000007' });
confere('começa com 000201010211', true, p.startsWith('000201010211'));
confere('contém br.gov.bcb.pix', true, p.includes('0014br.gov.bcb.pix'));
confere('contém valor 12.50', true, p.includes('540512.50'));
confere('nome sem acento', true, p.includes('5910MARIA JOSE'));
confere('cidade sem acento', true, p.includes('6009SAO PAULO'));
confere('txid', true, p.includes('0509COB000007'));
confere('CRC final válido', crc16(p.slice(0, -4)), p.slice(-4));

const q = pixPayload({ chave: '+5586999999999', nome: 'Loja', cidade: 'Teresina' });
confere('sem valor não tem campo 54', false, q.includes('5404') || q.includes('5405'));
confere('txid padrão ***', true, q.includes('0503***'));
confere('CRC final válido (sem valor)', crc16(q.slice(0, -4)), q.slice(-4));

const r = pixPayload({ chave: 'abc', nome: 'A'.repeat(40), cidade: 'B'.repeat(40), valor: 1 });
confere('nome cortado em 25', true, r.includes('5925' + 'A'.repeat(25)));
confere('cidade cortada em 15', true, r.includes('6015' + 'B'.repeat(15)));

console.log(falhas === 0 ? '\nTodos os testes passaram.' : `\n${falhas} falha(s).`);
process.exit(falhas === 0 ? 0 : 1);
