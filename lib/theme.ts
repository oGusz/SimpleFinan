/** Aparência escolhida pela pessoa. "system" segue o claro ou escuro do celular. */
export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'simplefinan:theme'
export const DEFAULT_THEME: ThemePreference = 'system'

/** Cor da barra do navegador e do sistema em cada tema: o fundo do app. */
export const THEME_COLOR: Record<ResolvedTheme, string> = { dark: '#1c2420', light: '#f4f8f6' }

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

/**
 * Roda no <head> antes de pintar a tela, para o tema certo aparecer de primeira, sem piscar.
 * Precisa ser autossuficiente: vira texto dentro de uma tag <script>.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem('${THEME_KEY}');if(p!=='light'&&p!=='dark')p='system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';}catch(e){}})()`
