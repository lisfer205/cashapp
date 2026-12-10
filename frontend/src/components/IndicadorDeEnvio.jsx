/**
 * ===============================================================
 * Indicador de envio
 *
 * O app salva na hora e envia ao GitHub em segundo plano. Este
 * componente e a parte visivel desse segundo plano, em tres
 * niveis de urgencia:
 *
 *   1. DISCRETO   "Enviando…", "Sem conexão · 2 aguardando" ou
 *                 "Sem internet · dados de 14:32". Um selo pequeno
 *                 no canto. Nao pede nada: o app tenta de novo
 *                 sozinho.
 *
 *   2. ATENCAO    O envio parou e precisa de alguem (chave de
 *                 acesso vencida, por exemplo). Aviso no topo, com
 *                 "Tentar de novo".
 *
 *   3. RECUSADO   Algo salvo aqui deixou de valer quando chegou ao
 *                 GitHub (outra pessoa mudou o que ele usava).
 *                 Aviso no topo, com o motivo, ate a pessoa
 *                 dispensar. Num app de dinheiro, um lancamento
 *                 nao pode sumir sem explicacao.
 * ===============================================================
 */

import { useDados } from '../store/dados.js';
import { usePwa } from '../store/pwa.js';
import Aviso from './Aviso.jsx';
import Icone from './Icone.jsx';

function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

/** "14:32" se foi hoje; "ontem, 14:32"; senao "25/08, 14:32". */
export function quandoFoi(iso, agora = new Date()) {
  const momento = new Date(iso);
  const hora = momento.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = (d) => d.toLocaleDateString('pt-BR');

  if (dia(momento) === dia(agora)) return hora;
  const ontem = new Date(agora);
  ontem.setDate(ontem.getDate() - 1);
  if (dia(momento) === dia(ontem)) return `ontem, ${hora}`;
  return `${momento.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hora}`;
}

/** Os avisos que pedem atencao, no topo do conteudo. */
export function AvisosDeEnvio() {
  const { envio, tentarEnviarDeNovo, dispensarRecusados } = useDados();
  const { erro, recusados, pendentes } = envio;

  return (
    <>
      {recusados.length > 0 && (
        <div className="aviso-topo">
          <Aviso tipo="erro">
            <strong>
              {recusados.length === 1
                ? 'Uma alteração não pôde ser salva'
                : `${recusados.length} alterações não puderam ser salvas`}
            </strong>
            <ul className="envio__recusados">
              {recusados.map((r) => (
                <li key={r.id}>
                  {r.descricao}: {r.mensagem}
                </li>
              ))}
            </ul>
            <p className="envio__explicacao">
              Alguém mudou estes dados enquanto a sua alteração esperava para ser enviada. Confira
              e faça de novo, se ainda fizer sentido.
            </p>
            <button type="button" className="botao botao--fantasma" onClick={dispensarRecusados}>
              Entendi
            </button>
          </Aviso>
        </div>
      )}

      {erro?.definitivo && (
        <div className="aviso-topo">
          <Aviso tipo="erro">
            <strong>
              {pendentes > 0
                ? `O envio parou (${plural(pendentes, 'alteração aguardando', 'alterações aguardando')})`
                : 'Não foi possível falar com o GitHub'}
            </strong>
            <p className="envio__explicacao">{erro.mensagem}</p>
            <p className="envio__explicacao">
              {pendentes > 0
                ? 'O que você salvou continua guardado neste aparelho e sai assim que o problema for resolvido.'
                : 'Os dados na tela são os da última vez que deu certo.'}
            </p>
            <button type="button" className="botao botao--fantasma" onClick={tentarEnviarDeNovo}>
              Tentar de novo
            </button>
          </Aviso>
        </div>
      )}
    </>
  );
}

/**
 * Versao nova do app, ja baixada. A troca e por toque, nunca
 * sozinha: recarregar no meio de um lancamento perderia o que
 * estava sendo digitado.
 */
export function AvisoDeAtualizacao() {
  const { atualizacaoDisponivel, atualizar } = usePwa();
  if (!atualizacaoDisponivel) return null;

  return (
    <div className="aviso-topo">
      <Aviso tipo="informacao">
        <strong>Nova versão do Cashapp.</strong>{' '}
        <button
          type="button"
          className="botao botao--fantasma"
          style={{ padding: '2px 10px', fontSize: 13 }}
          onClick={atualizar}
        >
          Atualizar agora
        </button>
      </Aviso>
    </div>
  );
}

/** O selo discreto, no canto. */
export function SeloDeEnvio() {
  const { envio } = useDados();
  const { pendentes, enviando, erro, desatualizado, contato } = envio;

  // Erro definitivo ja aparece no topo.
  if (erro?.definitivo) return null;

  // Nada aguardando, mas sem internet: diz de quando sao os dados.
  if (pendentes === 0) {
    if (!desatualizado) return null;
    return (
      <div className="selo-envio selo-envio--espera" role="status" aria-live="polite">
        <Icone nome="sem_internet" tamanho={15} />
        Sem internet
        {contato ? ` · dados de ${quandoFoi(contato)}` : ''}
      </div>
    );
  }

  const semConexao = Boolean(erro);

  return (
    <div
      className={`selo-envio${semConexao ? ' selo-envio--espera' : ''}`}
      role="status"
      aria-live="polite"
    >
      {semConexao ? (
        <>
          <Icone nome="sem_internet" tamanho={15} />
          Sem conexão ·{' '}
          {plural(pendentes, 'alteração aguardando', 'alterações aguardando')}
        </>
      ) : (
        <>
          <span className="selo-envio__ponto" aria-hidden="true" />
          {enviando ? 'Enviando…' : 'Aguardando envio…'}
        </>
      )}
    </div>
  );
}
