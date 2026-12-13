export const preferenceKey = 'sentinel-theme';
export const colorQuery = '(prefers-color-scheme: dark)';

export const themeBootstrap = `(function(){var saved;try{saved=localStorage.getItem(${JSON.stringify(preferenceKey)});}catch{}document.documentElement.dataset.theme=saved==='light'||saved==='dark'?saved:matchMedia(${JSON.stringify(colorQuery)}).matches?'dark':'light';})();`;
