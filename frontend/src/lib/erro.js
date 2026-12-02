/**
 * Erro que as telas sabem mostrar: mensagem em portugues pronta,
 * mais um codigo estavel para o app tratar casos especificos.
 *
 * Mora num arquivo proprio porque e usado por todas as camadas
 * (telas, servidor local, GitHub) -- e assim nenhuma delas precisa
 * importar a outra so para ter acesso a ele.
 */
export class ErroDaApi extends Error {
  constructor(mensagem, { codigo, status } = {}) {
    super(mensagem);
    this.name = 'ErroDaApi';
    this.codigo = codigo ?? 'erro_desconhecido';
    this.status = status ?? 0;
  }
}
