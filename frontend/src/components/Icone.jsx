/**
 * ===============================================================
 * Ícones do app
 *
 * Todos os ícones vêm da Lucide (traço fino, mesma grade de 24px),
 * para o app inteiro falar a mesma língua visual. Emoji muda de
 * desenho a cada celular e não aceita a cor do tema; ícone de
 * traço herda `currentColor` e fica na cor que pedirmos.
 *
 * O dado guarda um NOME curto em português ("carrinho", "casa"),
 * nunca o componente: o nome sobrevive a uma troca de biblioteca.
 *
 * Dado antigo guarda emoji. Ele NÃO é reescrito: a tradução é
 * feita aqui, na hora de desenhar (`resolverIcone`). Assim um
 * backup antigo restaurado aparece certo, e nenhum aparelho
 * precisa gravar nada para a troca acontecer. Quando a pessoa
 * edita e salva uma categoria, o nome novo vai junto.
 * ===============================================================
 */

import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpFromLine,
  BadgePercent,
  Baby,
  Banknote,
  Beer,
  Bike,
  Bitcoin,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Cake,
  Calculator,
  CalendarDays,
  Camera,
  Car,
  Cat,
  ChartColumn,
  ChartPie,
  Check,
  ChevronLeft,
  ChevronRight,
  Church,
  CircleCheck,
  CircleDollarSign,
  CircleHelp,
  ClipboardList,
  Clapperboard,
  CloudOff,
  Coffee,
  Coins,
  Compass,
  CreditCard,
  Dog,
  Droplet,
  Dumbbell,
  Ellipsis,
  FileText,
  Flame,
  Flower2,
  Fuel,
  Gamepad2,
  Gem,
  Gift,
  Glasses,
  Globe,
  GraduationCap,
  HandCoins,
  HandHeart,
  Hammer,
  Headphones,
  Heart,
  HeartPulse,
  Hotel,
  House,
  Info,
  KeyRound,
  Landmark,
  Laptop,
  LifeBuoy,
  Lightbulb,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Mountain,
  Music,
  NotebookPen,
  Package,
  Palette,
  Palmtree,
  ParkingMeter,
  PartyPopper,
  PawPrint,
  Pause,
  Pencil,
  Phone,
  PiggyBank,
  Pill,
  Pin,
  Pizza,
  Plane,
  Plug,
  Plus,
  Receipt,
  Repeat,
  Scissors,
  Settings,
  Shield,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Sprout,
  Star,
  Stethoscope,
  Store,
  Sun,
  SunMoon,
  Tag,
  Target,
  Ticket,
  TrainFront,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Truck,
  Tv,
  Umbrella,
  Users,
  Utensils,
  UtensilsCrossed,
  Vault,
  Wallet,
  Watch,
  Wifi,
  Wine,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

/**
 * Os ícones que a PESSOA pode escolher (categorias e metas),
 * agrupados como aparecem no seletor. A ordem dentro de cada
 * grupo é a ordem na tela.
 */
export const GRUPOS_DE_ICONES = [
  {
    rotulo: 'Casa e contas',
    icones: {
      casa: [House, 'Casa'],
      sofa: [Sofa, 'Móveis'],
      lampada: [Lightbulb, 'Luz'],
      gota: [Droplet, 'Água'],
      chama: [Flame, 'Gás'],
      wifi: [Wifi, 'Internet'],
      telefone: [Phone, 'Telefone'],
      tomada: [Plug, 'Energia'],
      martelo: [Hammer, 'Reforma'],
      ferramenta: [Wrench, 'Manutenção'],
      recibo: [Receipt, 'Recibo'],
      documento: [FileText, 'Documento'],
    },
  },
  {
    rotulo: 'Comida',
    icones: {
      carrinho: [ShoppingCart, 'Mercado'],
      talheres: [Utensils, 'Refeição'],
      restaurante: [UtensilsCrossed, 'Restaurante'],
      cafe: [Coffee, 'Café'],
      pizza: [Pizza, 'Lanche'],
      cerveja: [Beer, 'Bar'],
      vinho: [Wine, 'Vinho'],
      bolo: [Cake, 'Doces'],
    },
  },
  {
    rotulo: 'Transporte e viagem',
    icones: {
      carro: [Car, 'Carro'],
      combustivel: [Fuel, 'Combustível'],
      estacionamento: [ParkingMeter, 'Estacionamento'],
      onibus: [Bus, 'Ônibus'],
      trem: [TrainFront, 'Metrô'],
      bicicleta: [Bike, 'Bicicleta'],
      caminhao: [Truck, 'Frete'],
      aviao: [Plane, 'Viagem'],
      hotel: [Hotel, 'Hotel'],
      praia: [Palmtree, 'Praia'],
      montanha: [Mountain, 'Passeio'],
      globo: [Globe, 'Mundo'],
    },
  },
  {
    rotulo: 'Saúde e educação',
    icones: {
      remedio: [Pill, 'Remédio'],
      saude: [HeartPulse, 'Saúde'],
      medico: [Stethoscope, 'Médico'],
      academia: [Dumbbell, 'Academia'],
      oculos: [Glasses, 'Ótica'],
      livro: [BookOpen, 'Livros'],
      formatura: [GraduationCap, 'Escola'],
    },
  },
  {
    rotulo: 'Lazer',
    icones: {
      cinema: [Clapperboard, 'Cinema'],
      tv: [Tv, 'TV'],
      musica: [Music, 'Música'],
      fone: [Headphones, 'Fone'],
      jogo: [Gamepad2, 'Jogos'],
      ingresso: [Ticket, 'Ingresso'],
      camera: [Camera, 'Fotos'],
      festa: [PartyPopper, 'Festa'],
    },
  },
  {
    rotulo: 'Compras e cuidados',
    icones: {
      sacola: [ShoppingBag, 'Compras'],
      loja: [Store, 'Loja'],
      roupa: [Shirt, 'Roupas'],
      tesoura: [Scissors, 'Beleza'],
      joia: [Gem, 'Joias'],
      relogio: [Watch, 'Relógio'],
      presente: [Gift, 'Presente'],
      notebook: [Laptop, 'Computador'],
      celular: [Smartphone, 'Celular'],
      monitor: [Monitor, 'Eletrônicos'],
      pacote: [Package, 'Encomenda'],
    },
  },
  {
    rotulo: 'Pessoas e bichos',
    icones: {
      pessoas: [Users, 'Família'],
      bebe: [Baby, 'Bebê'],
      pata: [PawPrint, 'Pet'],
      cachorro: [Dog, 'Cachorro'],
      gato: [Cat, 'Gato'],
      coracao: [Heart, 'Carinho'],
      doacao: [HandHeart, 'Doação'],
      igreja: [Church, 'Igreja'],
      flor: [Flower2, 'Flores'],
    },
  },
  {
    rotulo: 'Dinheiro',
    icones: {
      maleta: [Briefcase, 'Trabalho'],
      cifrao: [CircleDollarSign, 'Dinheiro'],
      cedulas: [Banknote, 'Cédulas'],
      moedas: [Coins, 'Moedas'],
      mao_moedas: [HandCoins, 'Reembolso'],
      carteira: [Wallet, 'Carteira'],
      cartao: [CreditCard, 'Cartão'],
      banco: [Landmark, 'Banco'],
      cofrinho: [PiggyBank, 'Poupança'],
      cofre: [Vault, 'Cofre'],
      grafico: [TrendingUp, 'Investimento'],
      pizza_grafico: [ChartPie, 'Fundos'],
      barras: [ChartColumn, 'Relatório'],
      bitcoin: [Bitcoin, 'Cripto'],
      porcentagem: [BadgePercent, 'Desconto'],
      calculadora: [Calculator, 'Impostos'],
      etiqueta: [Tag, 'Venda'],
      predio: [Building2, 'Imóvel'],
      raio: [Zap, 'PIX'],
      repetir: [Repeat, 'Recorrente'],
    },
  },
  {
    rotulo: 'Metas e outros',
    icones: {
      estrela: [Star, 'Sonho'],
      alvo: [Target, 'Meta'],
      boia: [LifeBuoy, 'Reserva'],
      escudo: [Shield, 'Proteção'],
      guarda_chuva: [Umbrella, 'Previdência'],
      broto: [Sprout, 'Crescimento'],
      calendario: [CalendarDays, 'Anual'],
      brilho: [Sparkles, 'Especial'],
      alfinete: [Pin, 'Outros'],
    },
  },
];

/**
 * Ícones só da interface (setas, menus, avisos). Não aparecem no
 * seletor, mas usam o mesmo componente para ter o mesmo traço.
 */
const ICONES_DA_INTERFACE = {
  inicio: House,
  lancamentos: NotebookPen,
  resumos: ChartColumn,
  mais: Ellipsis,
  configuracoes: Settings,
  voltar: ArrowLeft,
  anterior: ChevronLeft,
  proximo: ChevronRight,
  seta_direita: ArrowRight,
  seta: ChevronRight,
  fechar: X,
  confirmado: Check,
  ok: CircleCheck,
  alerta: TriangleAlert,
  informacao: Info,
  editar: Pencil,
  excluir: Trash2,
  baixar: ArrowDownToLine,
  enviar: ArrowUpFromLine,
  bussola: Compass,
  lista: ClipboardList,
  pausa: Pause,
  sem_internet: CloudOff,
  sol: Sun,
  lua: Moon,
  automatico: SunMoon,
  paleta: Palette,
  chave: KeyRound,
  cadeado: Lock,
  escudo_ok: ShieldCheck,
  sair: LogOut,
  mais_um: Plus,
  ajuda: CircleHelp,
};

/** Todos os nomes que dá para desenhar, num mapa só. */
const TODOS = Object.assign(
  {},
  ICONES_DA_INTERFACE,
  ...GRUPOS_DE_ICONES.map((grupo) =>
    Object.fromEntries(Object.entries(grupo.icones).map(([nome, [comp]]) => [nome, comp])),
  ),
);

/** Nome legível de um ícone escolhível (para leitor de tela). */
export function rotuloDoIcone(nome) {
  for (const grupo of GRUPOS_DE_ICONES) {
    if (grupo.icones[nome]) return grupo.icones[nome][1];
  }
  return null;
}

/**
 * De emoji antigo para nome novo.
 *
 * Cobre tudo o que o app já gravou por padrão (categorias,
 * formas de pagamento, metas, patrimônio) e os emojis mais
 * prováveis de alguém ter digitado à mão. O seletor de variação
 * (U+FE0F) é tirado antes da busca: "✈️" e "✈" são o mesmo.
 */
const EMOJI_PARA_ICONE = {
  '🏠': 'casa',
  '🏡': 'casa',
  '🛒': 'carrinho',
  '🚗': 'carro',
  '🚙': 'carro',
  '💊': 'remedio',
  '📚': 'livro',
  '📖': 'livro',
  '🎓': 'formatura',
  '💡': 'lampada',
  '🧾': 'recibo',
  '🐾': 'pata',
  '🐶': 'cachorro',
  '🐕': 'cachorro',
  '🐱': 'gato',
  '🐈': 'gato',
  '🎬': 'cinema',
  '🍿': 'cinema',
  '🍽': 'restaurante',
  '🍴': 'talheres',
  '🍔': 'pizza',
  '🍕': 'pizza',
  '☕': 'cafe',
  '🍺': 'cerveja',
  '🍻': 'cerveja',
  '🍷': 'vinho',
  '🍰': 'bolo',
  '🎂': 'bolo',
  '🛍': 'sacola',
  '👕': 'roupa',
  '👗': 'roupa',
  '📺': 'tv',
  '✈': 'aviao',
  '🏨': 'hotel',
  '💇': 'tesoura',
  '💅': 'tesoura',
  '✂': 'tesoura',
  '🎁': 'presente',
  '🤝': 'doacao',
  '❤': 'coracao',
  '💼': 'maleta',
  '🎯': 'alvo',
  '🗓': 'calendario',
  '📅': 'calendario',
  '📆': 'calendario',
  '🏖': 'praia',
  '🌴': 'praia',
  '⛰': 'montanha',
  '🛠': 'ferramenta',
  '🔧': 'ferramenta',
  '🔨': 'martelo',
  '📈': 'grafico',
  '📊': 'barras',
  '🏷': 'etiqueta',
  '💸': 'mao_moedas',
  '💰': 'cifrao',
  '💲': 'cifrao',
  '🏦': 'banco',
  '🏛': 'banco',
  '🐷': 'cofrinho',
  '💳': 'cartao',
  '🏧': 'carteira',
  '👛': 'carteira',
  '⚡': 'raio',
  '💵': 'cedulas',
  '💴': 'cedulas',
  '📱': 'celular',
  '📲': 'celular',
  '⭐': 'estrela',
  '🌟': 'estrela',
  '🛟': 'boia',
  '📄': 'documento',
  '🏢': 'predio',
  '🪙': 'moedas',
  '👵': 'guarda_chuva',
  '☂': 'guarda_chuva',
  '💻': 'notebook',
  '🖥': 'monitor',
  '💍': 'joia',
  '💎': 'joia',
  '⌚': 'relogio',
  '📦': 'pacote',
  '📌': 'alfinete',
  '📍': 'alfinete',
  '❓': 'ajuda',
  '🎉': 'festa',
  '🎮': 'jogo',
  '🎵': 'musica',
  '🎶': 'musica',
  '🎟': 'ingresso',
  '🎫': 'ingresso',
  '📷': 'camera',
  '🏋': 'academia',
  '💪': 'academia',
  '👶': 'bebe',
  '👨‍👩‍👧': 'pessoas',
  '👥': 'pessoas',
  '⛽': 'combustivel',
  '🚌': 'onibus',
  '🚇': 'trem',
  '🚲': 'bicicleta',
  '🚚': 'caminhao',
  '🌐': 'globo',
  '🌍': 'globo',
  '📞': 'telefone',
  '📶': 'wifi',
  '🔌': 'tomada',
  '💧': 'gota',
  '🔥': 'chama',
  '🛋': 'sofa',
  '⛪': 'igreja',
  '🌸': 'flor',
  '💐': 'flor',
  '🌱': 'broto',
  '🛡': 'escudo',
  '🔁': 'repetir',
  '🧮': 'calculadora',
  '✨': 'brilho',
  '👓': 'oculos',
  '🩺': 'medico',
  '🏥': 'saude',
  '🎧': 'fone',
};

/** Ícone para quando não há nada ou não se reconhece o valor. */
export const ICONE_PADRAO = 'alfinete';

/**
 * Traduz o que veio do dado (nome novo, emoji antigo, nada) para
 * um nome que dá para desenhar.
 */
export function resolverIcone(valor, padrao = ICONE_PADRAO) {
  if (!valor) return padrao;
  if (TODOS[valor]) return valor;

  const semVariacao = String(valor).replace(/️/g, '');
  return EMOJI_PARA_ICONE[semVariacao] ?? padrao;
}

/**
 * Desenha um ícone.
 *
 * Decorativo por padrão (aria-hidden): quase sempre há um texto
 * ao lado dizendo o mesmo. Quando o ícone está sozinho num botão,
 * quem dá o nome é o `aria-label` do botão.
 */
export default function Icone({ nome, tamanho = 20, cor, traco = 1.9, className, style, padrao }) {
  const Componente = TODOS[resolverIcone(nome, padrao)] ?? TODOS[ICONE_PADRAO];

  return (
    <Componente
      size={tamanho}
      strokeWidth={traco}
      color={cor ?? 'currentColor'}
      className={className ? `icone ${className}` : 'icone'}
      style={style}
      aria-hidden="true"
      focusable="false"
    />
  );
}
