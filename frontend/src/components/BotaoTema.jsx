/**
 * Atalho para alternar entre claro e escuro.
 *
 * A escolha completa (Automático, Preto, Sépia e a cor de
 * destaque) fica em Configurações → Aparência. Este botão só
 * inverte a família: de um tema escuro vai para o Claro, de um
 * claro vai para o Escuro, mantendo a cor de destaque. E, como lá,
 * grava no perfil da pessoa quando ela já está no grupo.
 */

import { useTemaAtual } from '../lib/paleta.js';
import { useAparencia } from '../store/aparencia.js';
import Icone from './Icone.jsx';

export default function BotaoTema({ flutuante = false }) {
  const base = useTemaAtual();
  const escolher = useAparencia((s) => s.escolher);

  const proximo = base === 'escuro' ? 'claro' : 'escuro';

  return (
    <button
      type="button"
      className={`botao ${flutuante ? 'botao-tema-flutuante' : ''}`}
      onClick={() => escolher({ modo: proximo })}
      aria-label={`Mudar para o tema ${proximo}`}
      title={`Tema ${proximo}`}
    >
      <Icone nome={base === 'escuro' ? 'sol' : 'lua'} tamanho={18} />
    </button>
  );
}
