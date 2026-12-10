import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Layers,
  MessageSquareQuote,
  Newspaper,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import PageContainer from '../components/PageContainer';
import PageTitle from '../components/PageTitle';
import { useDialog } from '../context/CustomDialogContext';
import {
  DEFAULT_SITE_CMS_CONTENT,
  type SiteCmsContent,
  type SiteGalleryPhoto,
  type SiteHeroSlide,
  type SiteNewsItem,
  type SiteTestimonial,
} from '../types/siteCms';
import {
  fetchSiteCmsContent,
  resolvePreviewImageUrl,
  saveSiteCmsContent,
  uploadSiteImage,
} from '../utils/siteCmsService';

type TabKey = 'capa' | 'galeria' | 'secoes' | 'noticias' | 'depoimentos' | 'contatos';

const ALBUM_OPTIONS = ['Campeonatos', 'Amistosos', 'Nossos Atletas', 'Ações Sociais', 'Treinos'];

const SECTION_PHOTO_LABELS: {
  key: keyof SiteCmsContent['sectionPhotos'];
  label: string;
  hint: string;
}[] = [
  { key: 'aboutPrimary', label: 'Quem Somos — Foto Principal', hint: 'Usada na Home e na página Sobre' },
  { key: 'aboutSecondary', label: 'Quem Somos — Foto Secundária', hint: 'Colagem lateral na Home' },
  { key: 'futebolDestaque', label: 'Futebol de Base — Destaque', hint: 'Aba Base/Juvenil e página Modalidades' },
  { key: 'futebolFeminino', label: 'Futebol Feminino — Destaque', hint: 'Aba Feminino e página Modalidades' },
  { key: 'projetoSocial', label: 'Projeto Social / Bolsa CadÚnico', hint: 'Banner de chamada na Home' },
  { key: 'facaParteBanner', label: 'Capa da Página Faça Parte', hint: 'Fundo do topo em /faca-parte' },
  { key: 'patrocinadoresBanner', label: 'Banner Patrocinadores', hint: 'Fundo e seção em /patrocinadores' },
];

const cloneDefaults = (): SiteCmsContent =>
  JSON.parse(JSON.stringify(DEFAULT_SITE_CMS_CONTENT)) as SiteCmsContent;

function ImageThumb({
  src,
  alt,
  height = 140,
}: {
  src: string;
  alt: string;
  height?: number;
}) {
  const [erroredSrc, setErroredSrc] = useState<string | null>(null);
  const resolved = resolvePreviewImageUrl(src);
  const errored = erroredSrc === src;

  if (!src || errored) {
    return (
      <div
        style={{
          height,
          borderRadius: 10,
          background: '#edf2f8',
          color: '#4a5b70',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 12,
          textAlign: 'center',
          fontSize: '0.78rem',
          border: '1px dashed rgba(0,51,102,0.2)',
        }}
      >
        <ImageIcon size={24} style={{ marginBottom: 6, opacity: 0.6 }} />
        <span>Imagem padrão local: {src || 'Nenhuma'}</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setErroredSrc(src)}
      style={{
        width: '100%',
        height,
        objectFit: 'cover',
        objectPosition: 'center 25%',
        borderRadius: 10,
        display: 'block',
        background: '#001f42',
      }}
    />
  );
}

export default function AdminSite() {
  const { showAlert, showConfirm } = useDialog();
  const [content, setContent] = useState<SiteCmsContent>(cloneDefaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('capa');
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  // Novo upload de galeria
  const [newGalleryAlbum, setNewGalleryAlbum] = useState('Campeonatos');
  const [newGalleryEvent, setNewGalleryEvent] = useState('');
  const [newGalleryCaption, setNewGalleryCaption] = useState('');
  const galleryFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const data = await fetchSiteCmsContent();
      if (active) {
        setContent(data);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const updateContent = (updater: (prev: SiteCmsContent) => SiteCmsContent) => {
    setContent((prev) => updater(prev));
    setDirty(true);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await saveSiteCmsContent(content);
      setDirty(false);
      showAlert(
        'Alterações publicadas! O site institucional passará a exibir o novo conteúdo automaticamente.',
        'success',
        'Site atualizado'
      );
    } catch (error) {
      console.error(error);
      showAlert('Erro ao salvar alterações no Firestore.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    showConfirm(
      'Isso restaurará textos, slides, fotos padrão e links originais nesta tela. Você ainda precisará clicar em "Salvar Alterações no Site" para confirmar no banco.',
      () => {
        setContent(cloneDefaults());
        setDirty(true);
        showAlert('Valores padrão carregados. Clique em Salvar para aplicar.', 'info');
      },
      'warning',
      'Restaurar padrão do site?'
    );
  };

  const handleUploadForSlot = async (
    file: File | undefined,
    slotKey: string,
    onUrlReady: (url: string) => void
  ) => {
    if (!file) return;
    setUploadingSlot(slotKey);
    try {
      const url = await uploadSiteImage(file, slotKey);
      onUrlReady(url);
      showAlert('Foto enviada! Lembre-se de clicar em "Salvar Alterações no Site".', 'success');
    } catch (error) {
      console.error(error);
      showAlert(
        error instanceof Error ? error.message : 'Erro ao enviar imagem para o servidor.',
        'error'
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleAddGalleryPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    await handleUploadForSlot(file, 'galeria', (url) => {
      const newPhoto: SiteGalleryPhoto = {
        id: `gal-${Date.now()}`,
        url,
        album: newGalleryAlbum || 'Campeonatos',
        event: newGalleryEvent.trim() || undefined,
        caption: newGalleryCaption.trim() || 'Registro oficial da Associação REAL',
        visible: true,
      };
      updateContent((prev) => ({
        ...prev,
        gallery: [newPhoto, ...prev.gallery],
      }));
      setNewGalleryCaption('');
      setNewGalleryEvent('');
    });
  };

  const moveItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return arr;
    const copy = [...arr];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    return copy;
  };

  if (loading) {
    return (
      <PageContainer>
        <div style={{ padding: 40, textAlign: 'center', color: '#4a5b70' }}>
          Carregando gerenciador do Site Institucional...
        </div>
      </PageContainer>
    );
  }

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'capa', label: 'Capa & Números', icon: <Sparkles size={16} /> },
    { key: 'galeria', label: `Galeria (${content.gallery.length})`, icon: <ImageIcon size={16} /> },
    { key: 'secoes', label: 'Fotos das Seções', icon: <Layers size={16} /> },
    { key: 'noticias', label: `Notícias (${content.news.length})`, icon: <Newspaper size={16} /> },
    { key: 'depoimentos', label: 'Depoimentos', icon: <MessageSquareQuote size={16} /> },
    { key: 'contatos', label: 'Contatos & Links', icon: <Phone size={16} /> },
  ];

  const cardStyle: React.CSSProperties = {
    background: '#fff',
    borderRadius: 14,
    border: '1px solid rgba(0, 51, 102, 0.12)',
    padding: 20,
    boxShadow: '0 2px 10px rgba(0, 27, 56, 0.04)',
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid #cbd5e1',
    fontSize: '0.92rem',
    background: '#f8fafc',
    boxSizing: 'border-box',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.8rem',
    fontWeight: 700,
    color: '#003366',
    marginBottom: 5,
  };

  return (
    <PageContainer>
      <PageTitle
        title="Site Institucional"
        subtitle="Troque fotos da capa, galeria, notícias, depoimentos e links do site oficial sem precisar de programador."
      >
        <a
          href="https://rumoaoesporte.com.br"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 14px',
            borderRadius: 10,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#003366',
            fontWeight: 700,
            fontSize: '0.88rem',
            textDecoration: 'none',
          }}
        >
          <Globe size={16} />
          Abrir Site
          <ExternalLink size={14} />
        </a>

        <button
          type="button"
          onClick={handleResetDefaults}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 14px',
            borderRadius: 10,
            border: '1px solid #e2e8f0',
            background: '#f8fafc',
            color: '#475569',
            fontWeight: 700,
            fontSize: '0.86rem',
            cursor: 'pointer',
          }}
        >
          <RotateCcw size={15} />
          Restaurar Padrão
        </button>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '11px 20px',
            borderRadius: 10,
            border: 'none',
            background: dirty ? '#00a63a' : '#003366',
            color: '#fff',
            fontWeight: 800,
            fontSize: '0.9rem',
            cursor: saving ? 'wait' : 'pointer',
            boxShadow: dirty ? '0 8px 20px rgba(0, 166, 58, 0.25)' : 'none',
          }}
        >
          {dirty ? <Save size={17} /> : <CheckCircle2 size={17} />}
          {saving ? 'Salvando...' : dirty ? 'Salvar Alterações no Site *' : 'Tudo Salvo'}
        </button>
      </PageTitle>

      {/* Navegação por abas */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 24,
          paddingBottom: 12,
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '10px 16px',
                borderRadius: 999,
                border: active ? '1.5px solid #003366' : '1.5px solid #e2e8f0',
                background: active ? '#003366' : '#fff',
                color: active ? '#fff' : '#1e293b',
                fontWeight: 700,
                fontSize: '0.86rem',
                cursor: 'pointer',
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ABA 1: CAPA & NÚMEROS */}
      {activeTab === 'capa' && (
        <div style={{ display: 'grid', gap: 22 }}>
          {/* Faixa de Aviso */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <h3 style={{ margin: 0, color: '#003366' }}>Faixa de Aviso no Topo do Site</h3>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 700, fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={content.announcement.enabled}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      announcement: { ...p.announcement, enabled: e.target.checked },
                    }))
                  }
                />
                Exibir faixa no topo
              </label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              <div>
                <label style={labelStyle}>Texto do aviso</label>
                <input
                  style={inputStyle}
                  value={content.announcement.text}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      announcement: { ...p.announcement, text: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Texto do link</label>
                <input
                  style={inputStyle}
                  value={content.announcement.linkLabel}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      announcement: { ...p.announcement, linkLabel: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Destino do link</label>
                <input
                  style={inputStyle}
                  value={content.announcement.linkHref}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      announcement: { ...p.announcement, linkHref: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
          </div>

          {/* Textos da Capa (Hero) */}
          <div style={cardStyle}>
            <h3 style={{ marginTop: 0, color: '#003366' }}>Textos e Botões da Capa Principal</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div>
                <label style={labelStyle}>Etiqueta superior (Kicker)</label>
                <input
                  style={inputStyle}
                  value={content.hero.kicker}
                  onChange={(e) =>
                    updateContent((p) => ({ ...p, hero: { ...p.hero, kicker: e.target.value } }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Título principal (parte branca)</label>
                <input
                  style={inputStyle}
                  value={content.hero.title}
                  onChange={(e) =>
                    updateContent((p) => ({ ...p, hero: { ...p.hero, title: e.target.value } }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Palavra destaque (dourada)</label>
                <input
                  style={inputStyle}
                  value={content.hero.titleHighlight}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      hero: { ...p.hero, titleHighlight: e.target.value },
                    }))
                  }
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Subtítulo descritivo</label>
                <textarea
                  rows={2}
                  style={inputStyle}
                  value={content.hero.subtitle}
                  onChange={(e) =>
                    updateContent((p) => ({ ...p, hero: { ...p.hero, subtitle: e.target.value } }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Botão Verde — Texto</label>
                <input
                  style={inputStyle}
                  value={content.hero.primaryCtaLabel}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      hero: { ...p.hero, primaryCtaLabel: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Botão Verde — Link</label>
                <input
                  style={inputStyle}
                  value={content.hero.primaryCtaHref}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      hero: { ...p.hero, primaryCtaHref: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Botão Secundário — Texto</label>
                <input
                  style={inputStyle}
                  value={content.hero.secondaryCtaLabel}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      hero: { ...p.hero, secondaryCtaLabel: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>Botão Secundário — Link</label>
                <input
                  style={inputStyle}
                  value={content.hero.secondaryCtaHref}
                  onChange={(e) =>
                    updateContent((p) => ({
                      ...p,
                      hero: { ...p.hero, secondaryCtaHref: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
          </div>

          {/* Slides da Capa */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, color: '#003366' }}>Fotos do Carrossel da Capa (Hero)</h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                  Essas imagens aparecem em tela cheia com animação logo ao abrir o site.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const newSlide: SiteHeroSlide = {
                    id: `slide-${Date.now()}`,
                    imageUrl: '/images/hero-equipe-campo.webp',
                    alt: 'Atletas da Associação REAL',
                    caption: 'Novo registro oficial da Associação REAL',
                    location: 'Martins Soares — MG',
                  };
                  updateContent((p) => ({
                    ...p,
                    hero: { ...p.hero, slides: [...p.hero.slides, newSlide] },
                  }));
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#00a63a',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Plus size={16} />
                Adicionar Slide
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              {content.hero.slides.map((slide, idx) => (
                <div
                  key={slide.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: 14,
                    background: '#fcfdff',
                    display: 'grid',
                    gap: 10,
                  }}
                >
                  <ImageThumb src={slide.imageUrl} alt={slide.alt} height={150} />

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <label
                      style={{
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: '#003366',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      <Upload size={14} />
                      {uploadingSlot === slide.id ? 'Enviando...' : 'Trocar Foto'}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          void handleUploadForSlot(file, slide.id, (url) => {
                            updateContent((p) => ({
                              ...p,
                              hero: {
                                ...p.hero,
                                slides: p.hero.slides.map((s) =>
                                  s.id === slide.id ? { ...s, imageUrl: url } : s
                                ),
                              },
                            }));
                          });
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        updateContent((p) => ({
                          ...p,
                          hero: { ...p.hero, slides: moveItem(p.hero.slides, idx, -1) },
                        }))
                      }
                      title="Mover para antes"
                      style={{ padding: '8px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === content.hero.slides.length - 1}
                      onClick={() =>
                        updateContent((p) => ({
                          ...p,
                          hero: { ...p.hero, slides: moveItem(p.hero.slides, idx, 1) },
                        }))
                      }
                      title="Mover para depois"
                      style={{ padding: '8px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                    >
                      <ArrowDown size={14} />
                    </button>
                    {content.hero.slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateContent((p) => ({
                            ...p,
                            hero: {
                              ...p.hero,
                              slides: p.hero.slides.filter((s) => s.id !== slide.id),
                            },
                          }))
                        }
                        title="Remover slide"
                        style={{ padding: '8px', borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div>
                    <label style={labelStyle}>Localização</label>
                    <input
                      style={inputStyle}
                      value={slide.location}
                      onChange={(e) =>
                        updateContent((p) => ({
                          ...p,
                          hero: {
                            ...p.hero,
                            slides: p.hero.slides.map((s) =>
                              s.id === slide.id ? { ...s, location: e.target.value } : s
                            ),
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Legenda no card da capa</label>
                    <input
                      style={inputStyle}
                      value={slide.caption}
                      onChange={(e) =>
                        updateContent((p) => ({
                          ...p,
                          hero: {
                            ...p.hero,
                            slides: p.hero.slides.map((s) =>
                              s.id === slide.id ? { ...s, caption: e.target.value, alt: e.target.value } : s
                            ),
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Números de Impacto */}
          <div style={cardStyle}>
            <h3 style={{ marginTop: 0, color: '#003366' }}>Números de Impacto (Faixa Azul)</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              {content.stats.map((st) => (
                <div key={st.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <label style={labelStyle}>Número / Destaque</label>
                  <input
                    style={{ ...inputStyle, marginBottom: 8, fontWeight: 800 }}
                    value={st.value}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        stats: p.stats.map((x) => (x.id === st.id ? { ...x, value: e.target.value } : x)),
                      }))
                    }
                  />
                  <label style={labelStyle}>Descrição</label>
                  <input
                    style={inputStyle}
                    value={st.label}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        stats: p.stats.map((x) => (x.id === st.id ? { ...x, label: e.target.value } : x)),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: GALERIA DE FOTOS */}
      {activeTab === 'galeria' && (
        <div style={{ display: 'grid', gap: 22 }}>
          <div style={cardStyle}>
            <h3 style={{ marginTop: 0, color: '#003366' }}>Adicionar Nova Foto à Galeria</h3>
            <p style={{ marginTop: 0, fontSize: '0.86rem', color: '#64748b' }}>
              Escolha o álbum, escreva uma legenda curta e selecione a foto. Ela é otimizada
              automaticamente e aparece no site assim que você salvar.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, alignItems: 'end' }}>
              <div>
                <label style={labelStyle}>Álbum / Categoria</label>
                <select
                  style={inputStyle}
                  value={newGalleryAlbum}
                  onChange={(e) => setNewGalleryAlbum(e.target.value)}
                >
                  {ALBUM_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Nome do Evento (opcional)</label>
                <input
                  style={inputStyle}
                  placeholder="Ex.: Copa Regional 2026"
                  value={newGalleryEvent}
                  onChange={(e) => setNewGalleryEvent(e.target.value)}
                />
              </div>
              <div>
                <label style={labelStyle}>Legenda da Foto</label>
                <input
                  style={inputStyle}
                  placeholder="Ex.: Equipe Sub-11 comemorando vitória"
                  value={newGalleryCaption}
                  onChange={(e) => setNewGalleryCaption(e.target.value)}
                />
              </div>
              <div>
                <input
                  ref={galleryFileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleAddGalleryPhoto}
                />
                <button
                  type="button"
                  onClick={() => galleryFileRef.current?.click()}
                  disabled={uploadingSlot === 'galeria'}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: 8,
                    border: 'none',
                    background: '#00a63a',
                    color: '#fff',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <Upload size={16} />
                  {uploadingSlot === 'galeria' ? 'Enviando foto...' : 'Selecionar Foto e Adicionar'}
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
            {content.gallery.map((photo, idx) => (
              <div
                key={photo.id}
                style={{
                  ...cardStyle,
                  padding: 14,
                  opacity: photo.visible ? 1 : 0.62,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <ImageThumb src={photo.url} alt={photo.caption} height={160} />

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <label
                    style={{
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      padding: '7px 10px',
                      borderRadius: 8,
                      background: '#003366',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={13} />
                    {uploadingSlot === photo.id ? 'Enviando...' : 'Trocar'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadForSlot(file, photo.id, (url) => {
                          updateContent((p) => ({
                            ...p,
                            gallery: p.gallery.map((g) => (g.id === photo.id ? { ...g, url } : g)),
                          }));
                        });
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      updateContent((p) => ({ ...p, gallery: moveItem(p.gallery, idx, -1) }))
                    }
                    title="Subir na ordem"
                    style={{ padding: '7px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === content.gallery.length - 1}
                    onClick={() =>
                      updateContent((p) => ({ ...p, gallery: moveItem(p.gallery, idx, 1) }))
                    }
                    title="Descer na ordem"
                    style={{ padding: '7px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateContent((p) => ({
                        ...p,
                        gallery: p.gallery.map((g) =>
                          g.id === photo.id ? { ...g, visible: !g.visible } : g
                        ),
                      }))
                    }
                    title={photo.visible ? 'Ocultar do site' : 'Mostrar no site'}
                    style={{
                      padding: '7px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: photo.visible ? '#ecfdf5' : '#f1f5f9',
                      color: photo.visible ? '#15803d' : '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    {photo.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateContent((p) => ({
                        ...p,
                        gallery: p.gallery.filter((g) => g.id !== photo.id),
                      }))
                    }
                    title="Excluir foto"
                    style={{ padding: '7px', borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                <div>
                  <label style={labelStyle}>Álbum</label>
                  <select
                    style={inputStyle}
                    value={photo.album}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        gallery: p.gallery.map((g) =>
                          g.id === photo.id ? { ...g, album: e.target.value } : g
                        ),
                      }))
                    }
                  >
                    {ALBUM_OPTIONS.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Evento</label>
                  <input
                    style={inputStyle}
                    value={photo.event || ''}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        gallery: p.gallery.map((g) =>
                          g.id === photo.id ? { ...g, event: e.target.value } : g
                        ),
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>Legenda</label>
                  <input
                    style={inputStyle}
                    value={photo.caption}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        gallery: p.gallery.map((g) =>
                          g.id === photo.id ? { ...g, caption: e.target.value } : g
                        ),
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 3: FOTOS DAS SEÇÕES */}
      {activeTab === 'secoes' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 18 }}>
          {SECTION_PHOTO_LABELS.map(({ key, label, hint }) => {
            const currentUrl = content.sectionPhotos[key];
            const defaultUrl = DEFAULT_SITE_CMS_CONTENT.sectionPhotos[key];
            return (
              <div key={key} style={{ ...cardStyle, display: 'grid', gap: 12 }}>
                <div>
                  <h4 style={{ margin: 0, color: '#003366' }}>{label}</h4>
                  <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>{hint}</p>
                </div>
                <ImageThumb src={currentUrl} alt={label} height={175} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <label
                    style={{
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '9px 12px',
                      borderRadius: 8,
                      background: '#00a63a',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={14} />
                    {uploadingSlot === key ? 'Enviando...' : 'Trocar Foto'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadForSlot(file, key, (url) => {
                          updateContent((p) => ({
                            ...p,
                            sectionPhotos: { ...p.sectionPhotos, [key]: url },
                          }));
                        });
                      }}
                    />
                  </label>
                  {currentUrl !== defaultUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateContent((p) => ({
                          ...p,
                          sectionPhotos: { ...p.sectionPhotos, [key]: defaultUrl },
                        }))
                      }
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        color: '#475569',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      Padrão
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ABA 4: NOTÍCIAS & CONQUISTAS */}
      {activeTab === 'noticias' && (
        <div style={{ display: 'grid', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <p style={{ margin: 0, color: '#475569', fontSize: '0.92rem' }}>
              Publique novidades de torneios, ações sociais e conquistas da associação na página inicial.
            </p>
            <button
              type="button"
              onClick={() => {
                const novo: SiteNewsItem = {
                  id: `news-${Date.now()}`,
                  title: 'Nova conquista da Associação REAL',
                  category: 'Campeonatos',
                  date: 'Temporada 2026',
                  summary: 'Descreva aqui como foi a participação da equipe.',
                  imageUrl: '/images/hero-copa-kids.webp',
                  visible: true,
                };
                updateContent((p) => ({ ...p, news: [novo, ...p.news] }));
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 16px',
                borderRadius: 8,
                border: 'none',
                background: '#00a63a',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Plus size={16} />
              Nova Notícia
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
            {content.news.map((item) => (
              <div key={item.id} style={{ ...cardStyle, display: 'grid', gap: 10, opacity: item.visible ? 1 : 0.6 }}>
                <ImageThumb src={item.imageUrl} alt={item.title} height={150} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <label
                    style={{
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#003366',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={13} />
                    {uploadingSlot === item.id ? 'Enviando...' : 'Trocar Foto'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadForSlot(file, item.id, (url) => {
                          updateContent((p) => ({
                            ...p,
                            news: p.news.map((n) => (n.id === item.id ? { ...n, imageUrl: url } : n)),
                          }));
                        });
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateContent((p) => ({
                        ...p,
                        news: p.news.map((n) => (n.id === item.id ? { ...n, visible: !n.visible } : n)),
                      }))
                    }
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    {item.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateContent((p) => ({
                        ...p,
                        news: p.news.filter((n) => n.id !== item.id),
                      }))
                    }
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div>
                  <label style={labelStyle}>Título</label>
                  <input
                    style={inputStyle}
                    value={item.title}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        news: p.news.map((n) => (n.id === item.id ? { ...n, title: e.target.value } : n)),
                      }))
                    }
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={labelStyle}>Categoria</label>
                    <input
                      style={inputStyle}
                      value={item.category}
                      onChange={(e) =>
                        updateContent((p) => ({
                          ...p,
                          news: p.news.map((n) => (n.id === item.id ? { ...n, category: e.target.value } : n)),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Data / Tag</label>
                    <input
                      style={inputStyle}
                      value={item.date}
                      onChange={(e) =>
                        updateContent((p) => ({
                          ...p,
                          news: p.news.map((n) => (n.id === item.id ? { ...n, date: e.target.value } : n)),
                        }))
                      }
                    />
                  </div>
                </div>
                <div>
                  <label style={labelStyle}>Resumo</label>
                  <textarea
                    rows={3}
                    style={inputStyle}
                    value={item.summary}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        news: p.news.map((n) => (n.id === item.id ? { ...n, summary: e.target.value } : n)),
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 5: DEPOIMENTOS */}
      {activeTab === 'depoimentos' && (
        <div style={{ display: 'grid', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <p style={{ margin: 0, color: '#475569', fontSize: '0.92rem' }}>
              Depoimentos de pais, atletas, professores e empresas parceiras exibidos na página inicial.
            </p>
            <button
              type="button"
              onClick={() => {
                const novo: SiteTestimonial = {
                  id: `test-${Date.now()}`,
                  author: 'Responsável por Atleta',
                  role: 'Martins Soares — MG',
                  quote: 'Escreva aqui o depoimento real sobre a Associação REAL.',
                  visible: true,
                };
                updateContent((p) => ({ ...p, testimonials: [...p.testimonials, novo] }));
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 16px',
                borderRadius: 8,
                border: 'none',
                background: '#00a63a',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Plus size={16} />
              Adicionar Depoimento
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 16 }}>
            {content.testimonials.map((t) => (
              <div key={t.id} style={{ ...cardStyle, display: 'grid', gap: 10, opacity: t.visible ? 1 : 0.6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#003366' }}>{t.author}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() =>
                        updateContent((p) => ({
                          ...p,
                          testimonials: p.testimonials.map((x) =>
                            x.id === t.id ? { ...x, visible: !x.visible } : x
                          ),
                        }))
                      }
                      style={{ padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                    >
                      {t.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateContent((p) => ({
                          ...p,
                          testimonials: p.testimonials.filter((x) => x.id !== t.id),
                        }))
                      }
                      style={{ padding: '6px', borderRadius: 6, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div>
                  <label style={labelStyle}>Autor / Nome</label>
                  <input
                    style={inputStyle}
                    value={t.author}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        testimonials: p.testimonials.map((x) =>
                          x.id === t.id ? { ...x, author: e.target.value } : x
                        ),
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>Vínculo / Papel</label>
                  <input
                    style={inputStyle}
                    value={t.role}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        testimonials: p.testimonials.map((x) =>
                          x.id === t.id ? { ...x, role: e.target.value } : x
                        ),
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>Texto do Depoimento</label>
                  <textarea
                    rows={3}
                    style={inputStyle}
                    value={t.quote}
                    onChange={(e) =>
                      updateContent((p) => ({
                        ...p,
                        testimonials: p.testimonials.map((x) =>
                          x.id === t.id ? { ...x, quote: e.target.value } : x
                        ),
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 6: CONTATOS & LINKS */}
      {activeTab === 'contatos' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
          <div style={{ ...cardStyle, display: 'grid', gap: 12 }}>
            <h3 style={{ margin: 0, color: '#003366' }}>Contatos &amp; Endereço</h3>
            <div>
              <label style={labelStyle}>WhatsApp (somente números com 55)</label>
              <input
                style={inputStyle}
                value={content.contact.whatsapp}
                onChange={(e) =>
                  updateContent((p) => ({ ...p, contact: { ...p.contact, whatsapp: e.target.value } }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Telefone / WhatsApp exibido no site</label>
              <input
                style={inputStyle}
                value={content.contact.whatsappFormatted}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    contact: { ...p.contact, whatsappFormatted: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>E-mail Oficial</label>
              <input
                style={inputStyle}
                value={content.contact.email}
                onChange={(e) =>
                  updateContent((p) => ({ ...p, contact: { ...p.contact, email: e.target.value } }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Instagram (@)</label>
              <input
                style={inputStyle}
                value={content.contact.instagramHandle}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    contact: { ...p.contact, instagramHandle: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>URL do Instagram</label>
              <input
                style={inputStyle}
                value={content.contact.instagramUrl}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    contact: { ...p.contact, instagramUrl: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Endereço</label>
              <input
                style={inputStyle}
                value={content.contact.address}
                onChange={(e) =>
                  updateContent((p) => ({ ...p, contact: { ...p.contact, address: e.target.value } }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Horário de Atendimento</label>
              <input
                style={inputStyle}
                value={content.contact.officeHours}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    contact: { ...p.contact, officeHours: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          <div style={{ ...cardStyle, display: 'grid', gap: 12 }}>
            <h3 style={{ margin: 0, color: '#003366' }}>Links para o Sistema Web</h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
              Endereços usados pelos botões “Ir para o Formulário de Inscrição” e “Entrar” do site.
            </p>
            <div>
              <label style={labelStyle}>Formulário de Inscrição</label>
              <input
                style={inputStyle}
                value={content.portalLinks.registrationUrl}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    portalLinks: { ...p.portalLinks, registrationUrl: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Portal do Responsável / Aluno</label>
              <input
                style={inputStyle}
                value={content.portalLinks.studentLoginUrl}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    portalLinks: { ...p.portalLinks, studentLoginUrl: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Eventos e Campeonatos</label>
              <input
                style={inputStyle}
                value={content.portalLinks.eventsUrl}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    portalLinks: { ...p.portalLinks, eventsUrl: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Área do Professor</label>
              <input
                style={inputStyle}
                value={content.portalLinks.teacherUrl}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    portalLinks: { ...p.portalLinks, teacherUrl: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label style={labelStyle}>Painel Administrativo</label>
              <input
                style={inputStyle}
                value={content.portalLinks.adminLoginUrl}
                onChange={(e) =>
                  updateContent((p) => ({
                    ...p,
                    portalLinks: { ...p.portalLinks, adminLoginUrl: e.target.value },
                  }))
                }
              />
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
