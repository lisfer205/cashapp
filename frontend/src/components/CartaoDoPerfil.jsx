/**
 * O cartão da pessoa no topo de "Mais": foto, nome, papel, e onde
 * pôr ou trocar a própria foto.
 *
 * Tocar na foto abre a galeria (ou a câmera, no celular). A foto é
 * reduzida no aparelho (lib/foto.js) e gravada no perfil: aparece
 * para todo o grupo, em todos os aparelhos. Cada pessoa só mexe na
 * própria.
 */

import { useRef, useState } from 'react';

import { reduzirFoto } from '../lib/foto.js';
import { useDados } from '../store/dados.js';
import Avatar from './Avatar.jsx';
import Aviso from './Aviso.jsx';
import Icone from './Icone.jsx';

export default function CartaoDoPerfil() {
  const estado = useDados();
  const { perfil, grupo, salvarFoto, salvando } = estado;
  const seletor = useRef(null);
  const [erro, setErro] = useState(null);
  const [preparando, setPreparando] = useState(false);

  async function aoEscolher(evento) {
    const arquivo = evento.target.files?.[0];
    // Limpa para que escolher a mesma foto de novo também funcione.
    evento.target.value = '';
    if (!arquivo) return;

    setErro(null);
    setPreparando(true);
    try {
      const foto = await reduzirFoto(arquivo);
      await salvarFoto(foto);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setPreparando(false);
    }
  }

  async function tirarFoto() {
    setErro(null);
    try {
      await salvarFoto(null);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const ocupado = preparando || salvando;

  return (
    <div className="cartao" style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        <button
          type="button"
          className="perfil__foto"
          onClick={() => seletor.current?.click()}
          disabled={ocupado}
          aria-label={perfil.foto ? 'Trocar sua foto' : 'Pôr uma foto sua'}
        >
          <Avatar perfil={perfil} tamanho="grande" />
          <span className="perfil__camera" aria-hidden="true">
            <Icone nome="camera" tamanho={13} traco={2.2} />
          </span>
        </button>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 17, fontWeight: 600 }}>{perfil.nome}</div>
          <div className="dispositivos__detalhe">
            {perfil.papel === 'admin' ? 'Administrador' : 'Membro'} · {grupo?.nome}
          </div>

          {/*
            Sem foto, não há texto: o selo da câmera na própria
            bolinha já diz onde tocar.
          */}
          {preparando ? (
            <div className="perfil__acoes campo__dica">Preparando a foto…</div>
          ) : (
            perfil.foto && (
              <div className="perfil__acoes">
                <button
                  type="button"
                  className="link-botao"
                  onClick={() => seletor.current?.click()}
                  disabled={ocupado}
                >
                  Trocar foto
                </button>
                <button type="button" className="link-botao" onClick={tirarFoto} disabled={ocupado}>
                  Tirar foto
                </button>
              </div>
            )
          )}
        </div>
      </div>

      <input
        ref={seletor}
        type="file"
        accept="image/*"
        onChange={aoEscolher}
        className="somente-leitor"
        tabIndex={-1}
        aria-hidden="true"
      />

      {erro && (
        <div style={{ marginTop: 12 }}>
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </div>
  );
}
