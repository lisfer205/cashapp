/**
 * ===============================================================
 * Primeiro acesso
 *
 * A unica tela que aparece num servidor recem-instalado. Cria o
 * grupo familiar, o perfil administrador e a primeira passkey,
 * tudo num formulario so.
 *
 * Cuidado de seguranca que vale mencionar: esta tela fica aberta
 * enquanto o servidor nao tiver nenhuma passkey. No instante em
 * que a primeira e cadastrada, a rota do backend se fecha. Por
 * isso o texto avisa para fazer isso agora, e nao depois.
 * ===============================================================
 */

import { useEffect, useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import { verificacaoLocalDisponivel, passkeySuportada } from '../lib/passkey.js';
import { useSessao } from '../store/sessao.js';

const CORES_RESERVA = ['#0d7a56', '#2f6fb0', '#a8543f', '#7a5ea8'];

const MOEDAS = [
  { codigo: 'BRL', rotulo: 'Real (R$)' },
  { codigo: 'USD', rotulo: 'Dólar (US$)' },
  { codigo: 'EUR', rotulo: 'Euro (€)' },
];

export default function PrimeiroAcesso() {
  const { cadastrar, ocupado, erro, limparErro, coresDisponiveis } = useSessao();

  const cores = coresDisponiveis.length > 0 ? coresDisponiveis : CORES_RESERVA;

  const [nomeGrupo, setNomeGrupo] = useState('');
  const [nomePerfil, setNomePerfil] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [cor, setCor] = useState(cores[0]);
  const [temAutenticadorLocal, setTemAutenticadorLocal] = useState(null);

  // Descobre se o aparelho tem digital / Windows Hello, para o
  // texto do botao combinar com a realidade de quem esta lendo.
  useEffect(() => {
    let ativo = true;
    verificacaoLocalDisponivel().then((disponivel) => {
      if (ativo) setTemAutenticadorLocal(disponivel);
    });
    return () => {
      ativo = false;
    };
  }, []);

  function enviar(evento) {
    evento.preventDefault();
    limparErro();
    cadastrar({
      nomeGrupo: nomeGrupo.trim(),
      moeda,
      nomePerfil: nomePerfil.trim(),
      cor,
    });
  }

  const podeEnviar = nomeGrupo.trim().length >= 2 && nomePerfil.trim().length >= 2 && !ocupado;

  if (!passkeySuportada()) {
    return (
      <div className="tela-central">
        <div className="tela-central__conteudo">
          <div className="cartao">
            <Aviso tipo="erro">
              Este navegador não trabalha com passkeys. Use uma versão recente do Chrome, Edge,
              Firefox ou Safari.
            </Aviso>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tela-central">
      <div className="tela-central__conteudo">
        <div className="marca-grande">
          <img src="/icone.svg" alt="" />
          <h1>Bem-vindo ao Cashapp</h1>
          <p>
            Vamos criar sua conta. Leva menos de um minuto e não tem senha para inventar nem
            decorar.
          </p>
        </div>

        <div className="cartao">
          <form className="formulario" onSubmit={enviar}>
            <div className="campo">
              <label className="campo__rotulo" htmlFor="nome-grupo">
                Nome da família
              </label>
              <input
                id="nome-grupo"
                className="entrada"
                value={nomeGrupo}
                onChange={(e) => setNomeGrupo(e.target.value)}
                placeholder="Ex.: Casa dos Barbosa"
                maxLength={60}
                autoComplete="off"
                disabled={ocupado}
                required
              />
              <span className="campo__dica">
                É o nome do orçamento compartilhado. Dá para mudar depois.
              </span>
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="nome-perfil">
                Seu nome
              </label>
              <input
                id="nome-perfil"
                className="entrada"
                value={nomePerfil}
                onChange={(e) => setNomePerfil(e.target.value)}
                placeholder="Ex.: Luis"
                maxLength={40}
                autoComplete="given-name"
                disabled={ocupado}
                required
              />
              <span className="campo__dica">
                Você entra como administrador e pode adicionar outras pessoas depois.
              </span>
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="moeda">
                Moeda
              </label>
              <select
                id="moeda"
                className="entrada"
                value={moeda}
                onChange={(e) => setMoeda(e.target.value)}
                disabled={ocupado}
              >
                {MOEDAS.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.rotulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="campo">
              <span className="campo__rotulo" id="rotulo-cor">
                Sua cor
              </span>
              <div className="cores" role="group" aria-labelledby="rotulo-cor">
                {cores.map((opcao) => (
                  <button
                    key={opcao}
                    type="button"
                    className="cores__opcao"
                    style={{ background: opcao }}
                    aria-pressed={cor === opcao}
                    aria-label={`Cor ${opcao}`}
                    onClick={() => setCor(opcao)}
                    disabled={ocupado}
                  />
                ))}
              </div>
              <span className="campo__dica">
                Identifica seus lançamentos nos gráficos e nas listas.
              </span>
            </div>

            {erro && <Aviso tipo="erro">{erro}</Aviso>}

            <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeEnviar}>
              {ocupado ? (
                <>
                  <span className="girando" aria-hidden="true" />
                  Aguardando confirmação…
                </>
              ) : (
                'Criar conta e cadastrar acesso'
              )}
            </button>

            <Aviso tipo="informacao">
              {temAutenticadorLocal === false ? (
                <>
                  Seu navegador vai pedir para você usar o celular ou uma chave de segurança. Nada
                  do que for usado sai do seu aparelho.
                </>
              ) : (
                <>
                  Ao continuar, seu aparelho vai pedir sua <strong>digital, rosto ou PIN</strong>.
                  É assim que você entra daqui em diante — a chave fica guardada no aparelho e
                  nunca chega ao servidor.
                </>
              )}
            </Aviso>
          </form>
        </div>
      </div>
    </div>
  );
}
