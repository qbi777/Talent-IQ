export type AppRoute =
  | { type: 'home' }
  | { type: 'admin' }
  | { type: 'student'; slug: string; hash?: string };

export function parseLocationRoute(): AppRoute {
  const pathMatch = window.location.pathname.match(/^\/exam\/([^/?#]+)/);
  if (pathMatch && pathMatch[1]) {
    return {
      type: 'student',
      slug: decodeURIComponent(pathMatch[1]),
      hash: window.location.hash || undefined,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('exam');
  if (querySlug && querySlug.trim()) {
    return {
      type: 'student',
      slug: querySlug.trim(),
      hash: window.location.hash || undefined,
    };
  }
  if (window.location.pathname.startsWith('/admin')) {
    return { type: 'admin' };
  }
  return { type: 'home' };
}

export function buildRouteUrl(route: AppRoute): string {
  if (route.type === 'admin') return '/admin';
  if (route.type === 'student') {
    return `/exam/${encodeURIComponent(route.slug)}${route.hash || ''}`;
  }
  return '/';
}
