/**
 * Navegação principal.
 *
 * No celular fica fixa embaixo, ao alcance do polegar; em tela
 * larga vira uma barra no topo (só CSS, o mesmo componente).
 *
 * Cinco itens é o limite prático para caber sem apertar. As
 * telas menos frequentes — cartões, patrimônio, empréstimos e
 * configurações — ficam atrás de "Mais".
 */

import { NavLink } from 'react-router-dom';
import Icone from './Icone.jsx';

const ITENS = [
  { para: '/', icone: 'inicio', rotulo: 'Início', exato: true },
  { para: '/lancamentos', icone: 'lancamentos', rotulo: 'Lançamentos' },
  { para: '/resumos', icone: 'resumos', rotulo: 'Resumos' },
  { para: '/metas', icone: 'alvo', rotulo: 'Metas' },
  { para: '/mais', icone: 'mais', rotulo: 'Mais' },
];

export default function NavegacaoInferior() {
  return (
    <nav className="nav-inferior" aria-label="Navegação principal">
      {ITENS.map((item) => (
        <NavLink key={item.para} to={item.para} end={item.exato} className="nav-inferior__item">
          <span className="nav-inferior__icone" aria-hidden="true">
            <Icone nome={item.icone} tamanho={22} />
          </span>
          {item.rotulo}
        </NavLink>
      ))}
    </nav>
  );
}
