// Objeto CartaoProduto — trazido do estudo de objetos do Motos
// (Motos03/src/pages/products/components/ProductCard.tsx): cartão de
// vitrine com foto, selo, desconto %, categoria, nome, resumo,
// avaliação, preço e preço antigo riscado, botão adicionar.
// Correções ao portar: peso rotulado em kg (o original dizia g) e o
// carrinho vira evento — o objeto não conhece a loja.
// Métodos puros aqui; visual no VFP05 (executarCartaoProduto).
'use strict';

const PADRAO = {
  titulo: 'Produtos', fonteDados: '', tabela: '',
  campoNome: 'nome', campoPreco: 'preco', campoPrecoAntigo: 'preco_antigo',
  campoImagem: 'imagem', campoCategoria: 'categoria',
  campoDescricao: 'descricao', campoBadge: 'badge',
  textoBotao: 'Adicionar', tamanhoResumo: 110,
};

const numero = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

const CartaoProduto = {
  nome: 'CartaoProduto', tipo: 'visual', tabela: '',
  atributosPadrao: PADRAO,
  metodos: {
    formatarPreco(valor) {
      return numero(valor).toLocaleString('pt-BR',
        { style: 'currency', currency: 'BRL' });
    },
    percentualDesconto(preco, precoAntigo) {
      const atual = numero(preco), antigo = numero(precoAntigo);
      if (!antigo || antigo <= atual) return 0;
      return Math.round((1 - atual / antigo) * 100);
    },
    resumo(texto, tamanho) {
      const limite = Number(tamanho) || PADRAO.tamanhoResumo;
      const limpo = String(texto || '').trim();
      return limpo.length > limite
        ? limpo.slice(0, limite).trimEnd() + '…' : limpo;
    },
    // Registro -> dados prontos do cartão, pelos campos configurados.
    dados(registro, atributos) {
      const a = { ...PADRAO, ...(atributos || {}) };
      const r = registro || {};
      const preco = numero(r[a.campoPreco]);
      const antigo = numero(r[a.campoPrecoAntigo]);
      return {
        id: r.id,
        nome: String(r[a.campoNome] ?? '(sem nome)'),
        categoria: String(r[a.campoCategoria] ?? ''),
        imagem: String(r[a.campoImagem] ?? ''),
        badge: String(r[a.campoBadge] ?? ''),
        resumo: CartaoProduto.metodos.resumo(r[a.campoDescricao], a.tamanhoResumo),
        preco, precoFormatado: CartaoProduto.metodos.formatarPreco(preco),
        precoAntigo: antigo,
        precoAntigoFormatado: antigo > preco
          ? CartaoProduto.metodos.formatarPreco(antigo) : '',
        desconto: CartaoProduto.metodos.percentualDesconto(preco, antigo),
      };
    },
  },
};

module.exports = CartaoProduto;
