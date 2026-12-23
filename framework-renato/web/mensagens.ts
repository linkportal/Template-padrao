/**
 * Mensagens na tela — padrão Renato (21/12/2026):
 * - erro fica FIXO na tela, com texto selecionável e botão Copiar,
 *   para ele colar de volta no chat; nunca some sozinho;
 * - sucesso some sozinho depois de 6 segundos.
 * Sem dependência de framework de tela: cria elementos DOM simples.
 */

export function mostrarErro(mensagem: string): void {
  document.getElementById('framework-erro')?.remove();
  const caixa = document.createElement('div');
  caixa.id = 'framework-erro';
  caixa.setAttribute('role', 'alert');
  caixa.style.cssText =
    'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;' +
    'background:#3b0d0d;color:#fff;border:1px solid #a33;border-radius:8px;' +
    'padding:12px 16px;font:14px system-ui;user-select:text';
  const texto = document.createElement('span');
  texto.textContent = mensagem;
  texto.style.userSelect = 'text';
  const copiar = document.createElement('button');
  copiar.textContent = 'Copiar';
  copiar.style.marginLeft = '12px';
  copiar.onclick = () => { void navigator.clipboard?.writeText(mensagem); };
  const fechar = document.createElement('button');
  fechar.textContent = 'Fechar';
  fechar.style.marginLeft = '8px';
  fechar.onclick = () => caixa.remove();
  caixa.append(texto, copiar, fechar);
  document.body.appendChild(caixa);
}

export function mostrarSucesso(mensagem: string): void {
  document.getElementById('framework-sucesso')?.remove();
  const caixa = document.createElement('div');
  caixa.id = 'framework-sucesso';
  caixa.textContent = mensagem;
  caixa.style.cssText =
    'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;' +
    'background:#0d3b1e;color:#fff;border:1px solid #3a6;border-radius:8px;' +
    'padding:12px 16px;font:14px system-ui';
  document.body.appendChild(caixa);
  setTimeout(() => caixa.remove(), 6000); // sucesso: 6 segundos
}
