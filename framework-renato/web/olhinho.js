// Olhinho mostrar/ocultar senha — padrão Renato (27/12/2026):
// todo campo de senha (login, token Admin, chave A–F, credencial)
// ganha um botão de olho ao lado para conferir o que foi digitado/
// colado. Mostra só o que a pessoa acabou de digitar na caixa —
// valor já salvo nunca volta do servidor, então nunca aparece aqui.
//
// Uso: incluir este script na página (ou embutir o código) e pronto:
// ele liga sozinho, inclusive em campos criados depois (telas que
// desenham formulários por JavaScript), via MutationObserver.
// Manual: window.Olhinho.ligar(raizOpcional).
(function () {
  'use strict';
  var OLHO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/>' +
    '<circle cx="12" cy="12" r="3"/></svg>';
  var OLHO_FECHADO = '<svg viewBox="0 0 24 24" width="18" height="18" ' +
    'fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M17.94 17.94A10.6 10.6 0 0 1 12 19c-7 0-11-7-11-7a17.6 ' +
    '17.6 0 0 1 4.06-4.94M9.9 4.24A9.5 9.5 0 0 1 12 5c7 0 11 7 11 7a17.7 ' +
    '17.7 0 0 1-2.16 3.19M14.12 14.12A3 3 0 1 1 9.88 9.88"/>' +
    '<line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function estilo() {
    if (document.getElementById('olhinho-estilo')) return;
    var s = document.createElement('style');
    s.id = 'olhinho-estilo';
    s.textContent =
      '.campo-senha{position:relative;display:block;flex:1}' +
      '.campo-senha>input{width:100%;box-sizing:border-box;padding-right:42px}' +
      '.olhinho{position:absolute;right:4px;top:50%;transform:translateY(-50%);' +
      'background:none;border:0;cursor:pointer;padding:6px;line-height:0;' +
      'color:inherit;opacity:.75;border-radius:6px}' +
      '.olhinho:hover{opacity:1}';
    document.head.appendChild(s);
  }

  function ligarUm(campo) {
    if (!campo || campo.dataset.olhinho) return;
    campo.dataset.olhinho = '1';
    estilo();
    var caixa = document.createElement('span');
    caixa.className = 'campo-senha';
    campo.parentNode.insertBefore(caixa, campo);
    caixa.appendChild(campo);
    var botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'olhinho';
    botao.innerHTML = OLHO;
    botao.title = 'Mostrar senha';
    botao.setAttribute('aria-label', 'Mostrar senha');
    botao.onclick = function () {
      var mostrar = campo.type === 'password';
      campo.type = mostrar ? 'text' : 'password';
      botao.innerHTML = mostrar ? OLHO_FECHADO : OLHO;
      botao.title = mostrar ? 'Ocultar senha' : 'Mostrar senha';
      botao.setAttribute('aria-label', botao.title);
      campo.focus();
    };
    caixa.appendChild(botao);
  }

  function ligar(raiz) {
    (raiz || document).querySelectorAll('input[type="password"]')
      .forEach(ligarUm);
  }

  function iniciar() {
    ligar(document);
    new MutationObserver(function () { ligar(document); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  window.Olhinho = { ligar: ligar };
})();
