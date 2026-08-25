/**
 * ===============================================================
 * Tela inicial provisoria
 *
 * Confirma que a sessao funciona e ja entrega algo util: a lista
 * de dispositivos com acesso e o botao para cadastrar o celular.
 *
 * O painel de verdade — saldo, limites, metas — chega na Fase 4.
 * ===============================================================
 */

import { useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import Avatar from '../components/Avatar.jsx';
import BotaoTema from '../components/BotaoTema.jsx';
import { useSessao } from '../store/sessao.js';

function formatarData(iso) {
  if (!iso) return 'nunca';
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    );
  } catch {
    return iso;
  }
}

export default function Inicio() {
  const { perfil, grupo, perfis, passkeys, sair, adicionarDispositivo, ocupado, erro } =
    useSessao();

  const [apelido, setApelido] = useState('');

  function cadastrarDispositivo(evento) {
    evento.preventDefault();
    adicionarDispositivo(apelido.trim() || undefined);
    setApelido('');
  }

  return (
    <div className="pagina">
      <header className="cabecalho">
        <div className="cabecalho__marca">
          <Avatar perfil={perfil} tamanho="pequeno" />
          <div style={{ minWidth: 0 }}>
            <div className="cabecalho__nome">{perfil.nome}</div>
            <div className="dispositivos__detalhe">{grupo.nome}</div>
          </div>
        </div>
        <BotaoTema />
      </header>

      <main>
        <div className="cartao">
          <h1 style={{ fontSize: '23px', marginBottom: '8px' }}>Você está dentro 🎉</h1>
          <p className="texto-suave">
            A autenticação por passkey está funcionando. Seu grupo <strong>{grupo.nome}</strong>{' '}
            foi criado com a moeda <strong>{grupo.moeda}</strong> e já tem as categorias padrão
            cadastradas.
          </p>
          <p className="texto-suave" style={{ marginTop: '12px' }}>
            As telas de lançamentos, cartões, metas e resumos chegam nas próximas fases.
          </p>
        </div>

        {erro && (
          <div className="cartao">
            <Aviso tipo="erro">{erro}</Aviso>
          </div>
        )}

        <div className="cartao">
          <div className="cartao__titulo">Dispositivos com acesso</div>

          <ul className="dispositivos">
            {passkeys.map((chave) => (
              <li key={chave.id}>
                <span aria-hidden="true">{chave.com_backup ? '☁️' : '🔐'}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="dispositivos__nome">{chave.apelido}</div>
                  <div className="dispositivos__detalhe">
                    Último uso: {formatarData(chave.ultimo_uso_em)}
                    {chave.com_backup ? ' · sincronizado na sua conta' : ' · só neste aparelho'}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <form className="formulario" onSubmit={cadastrarDispositivo} style={{ marginTop: '18px' }}>
            <div className="campo">
              <label className="campo__rotulo" htmlFor="apelido">
                Adicionar outro dispositivo
              </label>
              <input
                id="apelido"
                className="entrada"
                value={apelido}
                onChange={(e) => setApelido(e.target.value)}
                placeholder="Ex.: Meu celular"
                maxLength={40}
                disabled={ocupado}
              />
              <span className="campo__dica">
                Abra o Cashapp no aparelho novo e cadastre por lá, ou clique abaixo e escolha
                &ldquo;usar outro dispositivo&rdquo; para ler um QR code com o celular.
              </span>
            </div>

            <button type="submit" className="botao" disabled={ocupado}>
              {ocupado ? 'Aguardando…' : 'Cadastrar este ou outro aparelho'}
            </button>
          </form>
        </div>

        <div className="cartao">
          <div className="cartao__titulo">Pessoas no grupo</div>
          <ul className="dispositivos">
            {perfis.map((p) => (
              <li key={p.id}>
                <Avatar perfil={p} tamanho="pequeno" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="dispositivos__nome">{p.nome}</div>
                  <div className="dispositivos__detalhe">
                    {p.papel === 'admin' ? 'Administrador' : 'Membro'}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="campo__dica" style={{ marginTop: '14px' }}>
            Adicionar outras pessoas exige decidir como dividir o limite de gastos entre elas, e
            isso depende dos cálculos da Fase 3.
          </p>
        </div>

        <div className="linha-botoes" style={{ marginTop: '16px' }}>
          <button type="button" className="botao botao--fantasma" onClick={sair} disabled={ocupado}>
            Sair
          </button>
        </div>
      </main>

      <footer className="rodape">
        Seus dados ficam no seu servidor, criptografados. Nenhuma conexão com terceiros.
      </footer>
    </div>
  );
}
