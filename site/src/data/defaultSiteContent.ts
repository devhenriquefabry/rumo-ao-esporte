export interface SiteHeroSlide {
  id: string;
  imageUrl: string;
  alt: string;
  caption: string;
  location: string;
}

export interface SiteStatItem {
  id: string;
  value: string;
  label: string;
}

export interface SiteGalleryPhoto {
  id: string;
  url: string;
  album: string;
  caption: string;
  event?: string;
  visible: boolean;
}

export interface SiteNewsItem {
  id: string;
  title: string;
  category: string;
  date: string;
  summary: string;
  imageUrl: string;
  visible: boolean;
}

export interface SiteTestimonial {
  id: string;
  author: string;
  role: string;
  quote: string;
  visible: boolean;
}

export interface SiteSponsorItem {
  name: string;
  logo: string;
  whatsapp: string;
}

export interface SiteCmsContent {
  announcement: {
    enabled: boolean;
    text: string;
    linkLabel: string;
    linkHref: string;
  };
  hero: {
    kicker: string;
    title: string;
    titleHighlight: string;
    subtitle: string;
    primaryCtaLabel: string;
    primaryCtaHref: string;
    secondaryCtaLabel: string;
    secondaryCtaHref: string;
    slides: SiteHeroSlide[];
  };
  stats: SiteStatItem[];
  sectionPhotos: {
    aboutPrimary: string;
    aboutSecondary: string;
    futebolDestaque: string;
    futebolFeminino: string;
    projetoSocial: string;
    facaParteBanner: string;
    patrocinadoresBanner: string;
  };
  gallery: SiteGalleryPhoto[];
  news: SiteNewsItem[];
  testimonials: SiteTestimonial[];
  contact: {
    whatsapp: string;
    whatsappFormatted: string;
    email: string;
    instagramHandle: string;
    instagramUrl: string;
    address: string;
    cityState: string;
    cep: string;
    cnpj: string;
    officeHours: string;
  };
  portalLinks: {
    appBaseUrl: string;
    registrationUrl: string;
    studentLoginUrl: string;
    eventsUrl: string;
    teacherUrl: string;
    adminLoginUrl: string;
  };
  updatedAt?: number;
}

export const SPONSORS_LIST: SiteSponsorItem[] = [
  { name: 'Padaria Dellacittà', logo: '/patrocinadores/a-padaria-dellacitta.png', whatsapp: '5533998288049' },
  { name: 'Route Coffee Corretora', logo: '/patrocinadores/route-coffee.png', whatsapp: '5533984269923' },
  { name: 'Mercado Central', logo: '/patrocinadores/mercado-central.png', whatsapp: '5533987493289' },
  { name: 'King Lanches', logo: '/patrocinadores/king-lanches.png', whatsapp: '5533984595910' },
  { name: 'Wesley Material de Construção', logo: '/patrocinadores/wesley-construcao.png', whatsapp: '5533984105250' },
  { name: 'Auto Escola Raça', logo: '/patrocinadores/autoescola-raca.png', whatsapp: '5533999601009' },
  { name: 'Impacto Performance', logo: '/patrocinadores/impacto-performance.png', whatsapp: '5533999341626' },
  { name: 'Templone Barbearia', logo: '/patrocinadores/templone-barbearia.png', whatsapp: '5533984021271' },
  { name: 'Arena G-Bol', logo: '/patrocinadores/g-bol.png', whatsapp: '5533984052123' },
  { name: 'Rodrigues de Carvalho Advogados', logo: '/patrocinadores/rodrigues-de-carvalho-advogados.png', whatsapp: '5533999988635' },
  { name: 'Sacolão do Valdinei', logo: '/patrocinadores/sacolao-do-valdinei.png', whatsapp: '5533999682084' },
  { name: 'Supermercado SuperMil', logo: '/patrocinadores/supermil.png', whatsapp: '553333422383' },
];

export const DEFAULT_SITE_CMS_CONTENT: SiteCmsContent = {
  announcement: {
    enabled: true,
    text: 'Inscrições 2026 abertas em Martins Soares-MG — Bolsas via CadÚnico.',
    linkLabel: 'Saiba como participar',
    linkHref: '/faca-parte',
  },
  hero: {
    kicker: 'Martins Soares — MG • Fundada em 2025',
    title: 'Transformando o futuro pelo esporte e ',
    titleHighlight: 'cidadania.',
    subtitle:
      'A Associação Rumo ao Esporte e ao Lazer (REAL) promove inclusão social, futebol de base masculino e feminino, cultura, saúde e oportunidades reais para crianças, jovens e famílias da nossa cidade.',
    primaryCtaLabel: 'Faça Parte',
    primaryCtaHref: '/faca-parte',
    secondaryCtaLabel: 'Entrar no Portal',
    secondaryCtaHref: 'https://app.rumoaoesporte.com.br/aluno/login',
    slides: [
      {
        id: 'slide-1',
        imageUrl: '/images/hero-equipe-campo.webp',
        alt: 'Atletas, professores e famílias reunidos no campo durante ação da Associação REAL',
        caption: 'Integração entre atletas, comissão técnica e famílias em Martins Soares',
        location: 'Martins Soares — MG',
      },
      {
        id: 'slide-2',
        imageUrl: '/images/hero-copa-kids.webp',
        alt: 'Equipes da Associação REAL com medalhas e bandeira na 1ª Copa Kids de Pinheiro de Minas',
        caption: 'Delegação REAL premiada na 1ª Copa Kids de Pinheiro de Minas',
        location: 'Pinheiro de Minas — MG',
      },
      {
        id: 'slide-3',
        imageUrl: '/images/hero-torneio-caparao.webp',
        alt: 'Equipe e diretoria da REAL no 3º Torneio do Marcão em Alto Caparaó',
        caption: 'Representando Martins Soares no 3º Torneio do Marcão',
        location: 'Alto Caparaó — MG',
      },
      {
        id: 'slide-4',
        imageUrl: '/images/hero-amistoso-manhumirim.webp',
        alt: 'Meninos e meninas uniformizados da equipe REAL em amistoso em Manhumirim',
        caption: 'Futebol masculino e feminino em intercâmbio esportivo regional',
        location: 'Manhumirim — MG',
      },
    ],
  },
  stats: [
    { id: 'stat-1', value: '100+', label: 'Atletas em formação esportiva' },
    { id: 'stat-2', value: '8', label: 'Categorias de base (Sub-05 a +18)' },
    { id: 'stat-3', value: '12+', label: 'Empresas parceiras apoiadoras' },
    { id: 'stat-4', value: '100%', label: 'Bolsa social garantida via CadÚnico' },
  ],
  sectionPhotos: {
    aboutPrimary: '/images/sobre-treinador-base.webp',
    aboutSecondary: '/images/sobre-comunidade.webp',
    futebolDestaque: '/images/futebol-acao-1.webp',
    futebolFeminino: '/images/atleta-retrato-3.webp',
    projetoSocial: '/images/sobre-comunidade.webp',
    facaParteBanner: '/images/hero-copa-kids.webp',
    patrocinadoresBanner: '/images/patrocinadores-backdrop.webp',
  },
  gallery: [
    {
      id: 'gal-1',
      url: '/images/hero-equipe-campo.webp',
      album: 'Ações Sociais',
      caption: 'Encontro das famílias, atletas e treinadores no campo',
      event: 'Ação Comunitária Martins Soares',
      visible: true,
    },
    {
      id: 'gal-2',
      url: '/images/hero-copa-kids.webp',
      album: 'Campeonatos',
      caption: 'Atletas e pais celebram conquistas na 1ª Copa Kids',
      event: '1ª Copa Kids de Pinheiro de Minas',
      visible: true,
    },
    {
      id: 'gal-3',
      url: '/images/hero-torneio-caparao.webp',
      album: 'Campeonatos',
      caption: 'Elenco e comissão técnica no 3º Torneio do Marcão',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-4',
      url: '/images/futebol-acao-1.webp',
      album: 'Campeonatos',
      caption: 'Condução de bola e técnica individual em quadra',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-5',
      url: '/images/futebol-acao-2.webp',
      album: 'Campeonatos',
      caption: 'Concentração e orientação da comissão técnica à beira da quadra',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-6',
      url: '/images/futebol-goleiro.webp',
      album: 'Campeonatos',
      caption: 'Goleiro da REAL em reposição rápida de jogo',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-7',
      url: '/images/futebol-disputa.webp',
      album: 'Campeonatos',
      caption: 'Marcação e competitividade com respeito em quadra',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-8',
      url: '/images/futebol-drible.webp',
      album: 'Campeonatos',
      caption: 'Formação técnica desde as categorias de base',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-9',
      url: '/images/futebol-ataque.webp',
      album: 'Campeonatos',
      caption: 'Arrancada ofensiva com o manto oficial da REAL',
      event: '3º Torneio do Marcão — Alto Caparaó',
      visible: true,
    },
    {
      id: 'gal-10',
      url: '/images/hero-amistoso-manhumirim.webp',
      album: 'Amistosos',
      caption: 'Equipe mista reunida antes da partida em Manhumirim',
      event: 'Amistoso Manhumirim — MG',
      visible: true,
    },
    {
      id: 'gal-11',
      url: '/images/amistoso-manhumirim-1.webp',
      album: 'Amistosos',
      caption: 'Categorias Sub-09, Sub-11 e Sub-15 em intercâmbio esportivo',
      event: 'Amistoso Manhumirim — MG',
      visible: true,
    },
    {
      id: 'gal-12',
      url: '/images/amistoso-reduto-1.webp',
      album: 'Amistosos',
      caption: 'Integração com equipes vizinhas no amistoso de Reduto',
      event: 'Amistoso Reduto — MG',
      visible: true,
    },
    {
      id: 'gal-13',
      url: '/images/amistoso-reduto-torcida.webp',
      album: 'Amistosos',
      caption: 'Arquibancada cheia de pais e familiares apoiando os jovens',
      event: 'Amistoso Reduto — MG',
      visible: true,
    },
    {
      id: 'gal-14',
      url: '/images/copa-kids-medalha.webp',
      album: 'Campeonatos',
      caption: 'Orgulho no peito: medalha conquistada na Copa Kids',
      event: '1ª Copa Kids de Pinheiro de Minas',
      visible: true,
    },
    {
      id: 'gal-15',
      url: '/images/copa-kids-equipe.webp',
      album: 'Campeonatos',
      caption: 'Time completo com medalhas e patrocinadores ao fundo',
      event: '1ª Copa Kids de Pinheiro de Minas',
      visible: true,
    },
    {
      id: 'gal-16',
      url: '/images/atleta-retrato-1.webp',
      album: 'Nossos Atletas',
      caption: 'Atleta da base vestindo o uniforme oficial da associação',
      event: 'Ensaio Oficial REAL',
      visible: true,
    },
    {
      id: 'gal-17',
      url: '/images/atleta-retrato-2.webp',
      album: 'Nossos Atletas',
      caption: 'Disciplina, alegria e pertencimento dentro e fora de campo',
      event: 'Ensaio Oficial REAL',
      visible: true,
    },
    {
      id: 'gal-18',
      url: '/images/atleta-retrato-3.webp',
      album: 'Nossos Atletas',
      caption: 'Esporte para todos: incentivo real ao futebol feminino',
      event: 'Ensaio Oficial REAL',
      visible: true,
    },
  ],
  news: [
    {
      id: 'news-1',
      title: 'Delegação da REAL conquista medalhas na 1ª Copa Kids de Pinheiro de Minas',
      category: 'Campeonatos',
      date: 'Agosto • 2026',
      summary:
        'Com torcida presente das famílias e apoio dos nossos patrocinadores, nossas categorias de base brilharam dentro e fora das quadras.',
      imageUrl: '/images/copa-kids-equipe.webp',
      visible: true,
    },
    {
      id: 'news-2',
      title: 'Participação de destaque no 3º Torneio do Marcão em Alto Caparaó',
      category: 'Competições',
      date: 'Temporada 2026',
      summary:
        'Atletas de Martins Soares representaram a cidade com garra, espírito esportivo e integração regional frente a grandes escolinhas da região.',
      imageUrl: '/images/hero-torneio-caparao.webp',
      visible: true,
    },
    {
      id: 'news-3',
      title: 'Amistosos em Manhumirim, Reduto e Ubá fortalecem formação dos jovens',
      category: 'Intercâmbio',
      date: 'Maio • 2026',
      summary:
        'Encontros nas categorias Sub-09, Sub-11, Sub-13 e Sub-15 promovem vivência esportiva, amizade e experiência de jogo para meninos e meninas.',
      imageUrl: '/images/amistoso-reduto-1.webp',
      visible: true,
    },
    {
      id: 'news-4',
      title: 'Ação de Páscoa e acolhimento às famílias no campo de treinamento',
      category: 'Ação Social',
      date: 'Comunidade',
      summary:
        'Mais que treinos: momentos de partilha, entrega de lembranças e fortalecimento dos laços comunitários entre diretoria, pais e atletas.',
      imageUrl: '/images/hero-equipe-campo.webp',
      visible: true,
    },
  ],
  testimonials: [
    {
      id: 'test-1',
      author: 'Mãe de atleta Sub-11',
      role: 'Família Associada • Martins Soares-MG',
      quote:
        'Ver meu filho animado para treinar, com uniforme, acompanhamento de verdade e cercado de bons valores mudou a rotina da nossa casa.',
      visible: true,
    },
    {
      id: 'test-2',
      author: 'Empresário Parceiro',
      role: 'Patrocinador Oficial REAL',
      quote:
        'Apoiar a Associação Rumo ao Esporte é investir direto no futuro das nossas crianças. A organização com documentos, prestação de contas e eventos passa total confiança.',
      visible: true,
    },
    {
      id: 'test-3',
      author: 'Comissão Técnica REAL',
      role: 'Formação Esportiva e Cidadã',
      quote:
        'No campo e na quadra ensinamos disciplina, respeito aos colegas e responsabilidade escolar. O talento aparece quando existe oportunidade contínua.',
      visible: true,
    },
  ],
  contact: {
    whatsapp: '5533999786088',
    whatsappFormatted: '(33) 99978-6088',
    email: 'rumoaoesporte@gmail.com',
    instagramHandle: '@rumoaoesporte2025',
    instagramUrl: 'https://www.instagram.com/rumoaoesporte2025/',
    address: 'Avenida Cota Emerick, nº 87, Centro',
    cityState: 'Martins Soares — MG',
    cep: '36972-000',
    cnpj: '60.642.277/0001-40',
    officeHours: 'Segunda a Sexta, 08h às 18h',
  },
  portalLinks: {
    appBaseUrl: 'https://app.rumoaoesporte.com.br',
    registrationUrl: 'https://app.rumoaoesporte.com.br/',
    studentLoginUrl: 'https://app.rumoaoesporte.com.br/aluno/login',
    eventsUrl: 'https://app.rumoaoesporte.com.br/eventos',
    teacherUrl: 'https://app.rumoaoesporte.com.br/professor',
    adminLoginUrl: 'https://app.rumoaoesporte.com.br/admin/login',
  },
};
