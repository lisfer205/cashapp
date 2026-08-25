/**
 * Alterna entre tema claro e escuro.
 *
 * Cuida sozinho de aplicar o tema no documento e de memorizar a
 * escolha. Quem nunca escolheu nada continua seguindo o tema do
 * sistema operacional — nao forcamos uma preferencia.
 */

import { useEffect, useState } from 'react';

function temaEmUso() {
  const escolhido = document.documentElement.getAttribute('data-tema');
  if (escolhido === 'claro' || escolhido === 'escuro') return escolhido;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

export default function BotaoTema({ flutuante = false }) {
  const [tema, setTema] = useState(temaEmUso);

  useEffect(() => {
    document.documentElement.setAttribute('data-tema', tema);
    try {
      localStorage.setItem('cashapp:tema', tema);
    } catch {
      // Sem localStorage o tema so nao persiste entre visitas.
    }
  }, [tema]);

  const proximo = tema === 'escuro' ? 'claro' : 'escuro';

  return (
    <button
      type="button"
      className={`botao ${flutuante ? 'botao-tema-flutuante' : ''}`}
      onClick={() => setTema(proximo)}
      aria-label={`Mudar para o tema ${proximo}`}
      title={`Tema ${proximo}`}
    >
      {tema === 'escuro' ? '☀️' : '🌙'}
    </button>
  );
}
