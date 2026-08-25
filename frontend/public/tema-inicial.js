/**
 * Aplica o tema escolhido antes da tela ser desenhada.
 *
 * Roda de forma sincrona no <head> de proposito: se esperasse o
 * React carregar, quem usa tema escuro veria um flash branco.
 *
 * Quando nao ha escolha salva, nao fazemos nada e o CSS assume o
 * tema do sistema operacional.
 */
(function () {
  try {
    var salvo = localStorage.getItem('cashapp:tema');
    if (salvo === 'claro' || salvo === 'escuro') {
      document.documentElement.setAttribute('data-tema', salvo);
    }
  } catch (e) {
    // localStorage bloqueado (janela anonima, cookies desligados).
    // Nao e problema: o app segue com o tema do sistema.
  }
})();
