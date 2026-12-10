/**
 * Menu das telas menos frequentes.
 *
 * A navegação de baixo cabe cinco itens sem apertar. Cartões,
 * patrimônio, empréstimos e configurações são telas de consulta
 * ou de cadastro, não de uso diário — ficam aqui.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';

import Avatar from '../components/Avatar.jsx';
import { FolhaDeDesconectar } from '../components/EsteAparelho.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { dinheiro } from '../lib/formato.js';
import { totaisDeEmprestimos } from '../lib/emprestimos.js';
import { hoje as hojeDeVerdade } from '../lib/datas.js';
import { patrimonioLiquido } from '../lib/patrimonio.js';
import { cartoesDeCredito, podeFazer, useDados } from '../store/dados.js';
import { usePwa } from '../store/pwa.js';
import Icone from '../components/Icone.jsx';

export default function Mais() {
  const estado = useDados();
  const [desconectando, setDesconectando] = useState(false);
  const { podeInstalar, instalar } = usePwa();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';

  const emprestimos = totaisDeEmprestimos(estado.emprestimos, hoje);
  const liquido = patrimonioLiquido(estado.patrimonio, emprestimos, hoje);
  const cartoes = cartoesDeCredito(estado);

  /**
   * O que a pessoa não pode ver simplesmente não aparece aqui.
   *
   * Isso é organização, não segurança: as permissões combinam o
   * que cada um mexe, mas todo aparelho do grupo tem a chave dos
   * dados. Ver docs/ONDE-PARAMOS.md.
   */
  const itens = [
    {
      para: '/cartoes',
      icone: 'cartao',
      rotulo: 'Contas e cartões',
      detalhe:
        cartoes.length > 0
          ? `${cartoes.length} ${cartoes.length === 1 ? 'cartão' : 'cartões'}`
          : 'nenhum cadastrado',
    },
    podeFazer(estado, 'ver_patrimonio') && {
      para: '/patrimonio',
      icone: 'cofrinho',
      rotulo: 'Patrimônio',
      detalhe: dinheiro(liquido.liquido, moeda),
    },
    podeFazer(estado, 'ver_emprestimos') && {
      para: '/emprestimos',
      icone: 'mao_moedas',
      rotulo: 'Empréstimos',
      detalhe:
        emprestimos.aReceber > 0 || emprestimos.aPagar > 0
          ? `${dinheiro(emprestimos.aReceber, moeda)} a receber`
          : 'nenhum em aberto',
    },
    {
      para: '/configuracoes',
      icone: 'configuracoes',
      rotulo: 'Configurações',
      detalhe: 'suas permissões, e o resto se você puder',
    },
  ].filter(Boolean);

  return (
    <>
      <TelaCabecalho titulo="Mais" subtitulo={estado.grupo?.nome} />

      <div className="cartao" style={{ marginBottom: 16 }}>
        <div className="entre">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <Avatar perfil={estado.perfil} tamanho="grande" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 17, fontWeight: 600 }}>{estado.perfil.nome}</div>
              <div className="dispositivos__detalhe">
                {estado.perfil.papel === 'admin' ? 'Administrador' : 'Membro'} ·{' '}
                {estado.grupo?.nome}
              </div>
            </div>
          </div>
        </div>
      </div>

      {podeInstalar && (
        <button
          type="button"
          className="botao botao--destaque botao--grande"
          style={{ width: '100%', marginBottom: 16 }}
          onClick={instalar}
        >
          <Icone nome="celular" tamanho={18} /> Instalar o app neste aparelho
        </button>
      )}

      <div className="cartao">
        <nav className="menu">
          {itens.map((item) => (
            <Link key={item.para} to={item.para} className="menu__item">
              <span className="menu__icone" aria-hidden="true">
                <Icone nome={item.icone} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block' }}>{item.rotulo}</span>
                <span className="dispositivos__detalhe">{item.detalhe}</span>
              </span>
              <span className="menu__seta" aria-hidden="true">
                <Icone nome="seta" tamanho={18} />
              </span>
            </Link>
          ))}
        </nav>
      </div>

      <div style={{ marginTop: 18 }}>
        <button
          type="button"
          className="botao botao--fantasma"
          onClick={() => setDesconectando(true)}
          style={{ width: '100%' }}
        >
          Desconectar este aparelho
        </button>
      </div>

      {desconectando && <FolhaDeDesconectar aoFechar={() => setDesconectando(false)} />}

      <p className="rodape">
        Seus dados ficam num repositório privado do GitHub,
        <br />
        criptografados neste aparelho antes de sair dele.
      </p>
    </>
  );
}
