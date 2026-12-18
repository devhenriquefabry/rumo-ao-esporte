import { Capacitor } from '@capacitor/core';

/**
 * true quando o sistema roda dentro do app instalado pela Google Play ou App Store
 * (Capacitor). No navegador e no PWA continua false: nada muda para o site.
 */
export const IS_NATIVE_APP = Capacitor.isNativePlatform();

/** 'android' | 'ios' | 'web' */
export const NATIVE_PLATFORM = Capacitor.getPlatform();

/** Endereço público do sistema. Dentro do app a origem é https://localhost ou capacitor://localhost. */
export const PUBLIC_SITE_ORIGIN = 'https://rumoaoesporte.com.br';

/**
 * Origem para montar links que serão COMPARTILHADOS com outras pessoas
 * (link de chamada, de evento, de login...). No app, window.location.origin
 * aponta para o próprio aparelho e o link não abriria para ninguém.
 */
export const getPublicOrigin = () => (IS_NATIVE_APP ? PUBLIC_SITE_ORIGIN : window.location.origin);
