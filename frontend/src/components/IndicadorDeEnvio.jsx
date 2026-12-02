/**
 * ===============================================================
 * Indicador de envio
 *
 * O app salva na hora e envia ao GitHub em segundo plano. Este
 * componente e a parte visivel desse segundo plano, em tres
 * niveis de urgencia:
 *
 *   1. DISCRETO   "Enviando…" ou "Sem conexão · 2 aguardando".
 *                 Um selo pequeno no canto. Nao pede nada: o app
 *                 tenta de novo sozinho.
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
import Aviso from './Aviso.jsx';

function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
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
              O envio parou{pendentes > 0 ? ` (${plural(pendentes, 'alteração aguardando', 'alterações aguardando')})` : ''}
            </strong>
            <p className="envio__explicacao">{erro.mensagem}</p>
            <p className="envio__explicacao">
              O que você salvou continua guardado neste aparelho e sai assim que o problema for
              resolvido.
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

/** O selo discreto, no canto. */
export function SeloDeEnvio() {
  const { envio } = useDados();
  const { pendentes, enviando, erro } = envio;

  // Tudo enviado: nada a mostrar. Erro definitivo ja aparece no topo.
  if (pendentes === 0 || erro?.definitivo) return null;

  const semConexao = Boolean(erro);

  return (
    <div
      className={`selo-envio${semConexao ? ' selo-envio--espera' : ''}`}
      role="status"
      aria-live="polite"
    >
      {semConexao ? (
        <>
          <span aria-hidden="true">⏸</span> Sem conexão ·{' '}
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
