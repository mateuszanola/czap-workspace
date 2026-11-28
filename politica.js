// Quem pode ser lido e quem pode receber mensagem: so clientes cadastrados.
// Usado pelo e-mail e pelo WhatsApp (sem Electron, testado em politica.test.js).
const path = require('path');
const fs = require('fs');

// Cliente = { nome, whatsapp, email }. Numeros guardados so com digitos e DDI 55.
function soDigitos(n) { return String(n || '').replace(/\D/g, ''); }
function numero(n) {
  const d = soDigitos(n);
  return d.length === 10 || d.length === 11 ? `55${d}` : d; // sem DDI: assume Brasil
}
// WhatsApp pode ter ou nao o 9 apos o DDD (contas antigas): compara pelos ultimos 8 digitos + DDD.
function mesmoNumero(a, b) {
  const x = numero(a), y = numero(b);
  if (!x || !y) return false;
  const chave = (n) => (n.startsWith('55') && n.length >= 12 ? n.slice(2, 4) + n.slice(-8) : n);
  return chave(x) === chave(y);
}
const emailLimpo = (e) => String(e || '').trim().toLowerCase().replace(/^.*<([^>]+)>.*$/, '$1');

const clientePorEmail = (clientes, e) => clientes.find((c) => c.email && emailLimpo(c.email) === emailLimpo(e));
const clientePorNumero = (clientes, n) => clientes.find((c) => c.whatsapp && mesmoNumero(c.whatsapp, n));
const clientePorNome = (clientes, nome) => {
  const q = String(nome || '').trim().toLowerCase();
  return q ? clientes.filter((c) => c.nome.toLowerCase().includes(q)) : [];
};

// Arquivo para anexar: so de dentro da pasta de trabalho (impede mandar ~/.ssh, senhas etc.).
function arquivoDaPasta(pasta, arquivo) {
  const real = fs.realpathSync(path.resolve(pasta, arquivo));
  const base = fs.realpathSync(pasta);
  if (real !== base && !real.startsWith(base + path.sep)) throw new Error(`O arquivo ${arquivo} está fora da pasta de trabalho.`);
  if (!fs.statSync(real).isFile()) throw new Error(`${arquivo} não é um arquivo.`);
  return real;
}

// Nome seguro para salvar um anexo recebido, sem sobrescrever nada.
function nomeLivre(pasta, nome) {
  const base = path.basename(String(nome || 'anexo')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '') || 'anexo';
  const { name, ext } = path.parse(base);
  let alvo = path.join(pasta, base), i = 1;
  while (fs.existsSync(alvo)) alvo = path.join(pasta, `${name} (${i++})${ext}`);
  return alvo;
}

module.exports = { numero, mesmoNumero, emailLimpo, clientePorEmail, clientePorNumero, clientePorNome, arquivoDaPasta, nomeLivre };
