export function validDocument(value: string): boolean {
  if (!/^[\d.\/-]+$/.test(value.trim())) return false;
  const d = value.replace(/\D/g, '');
  if (![11, 14].includes(d.length) || /^(\d)\1+$/.test(d)) return false;
  const digit = (s: string, weights: number[]) => {
    const remainder = [...s].reduce((sum, n, i) => sum + Number(n) * weights[i], 0) % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const cpf = d.length === 11;
  const base = d.slice(0, -2);
  const w1 = cpf ? [10,9,8,7,6,5,4,3,2] : [5,4,3,2,9,8,7,6,5,4,3,2];
  const w2 = cpf ? [11,10,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
  const first = digit(base, w1);
  return d.endsWith(`${first}${digit(base + first, w2)}`);
}
export function validateRegistration(data: { cpfCnpj: string; fairId: string; pixType: string; pixKey: string }) {
  if (!validDocument(data.cpfCnpj || '')) throw new Error('Informe um CPF ou CNPJ válido.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.fairId || '')) throw new Error('Selecione uma feira.');
  let key = (data.pixKey || '').trim();
  let valid = false;
  switch (data.pixType) {
    case 'cpf': valid = validDocument(key); key = key.replace(/\D/g, ''); break;
    case 'email': valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key) && key.length <= 77; break;
    case 'celular': key = key.replace(/[\s()-]/g, ''); if (/^\d{11}$/.test(key)) key = '+55' + key; valid = /^\+55[1-9]\d9\d{8}$/.test(key); break;
    case 'aleatoria': valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key); break;
  }
  if (!valid) throw new Error('Informe uma chave Pix válida para o tipo selecionado.');
  return { cpfCnpj: data.cpfCnpj.replace(/\D/g, ''), fairId: data.fairId, pixType: data.pixType, pixKey: key };
}
