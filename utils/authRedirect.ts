const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

export const getAuthRedirectUrl = (): string => {
  const configuredRedirect = import.meta.env.VITE_AUTH_REDIRECT_URL?.trim();
  if (configuredRedirect) {
    return trimTrailingSlash(configuredRedirect) + '/';
  }

  if (typeof window === 'undefined') {
    return '/';
  }

  const baseUrl = import.meta.env.BASE_URL || '/';
  return new URL(baseUrl, window.location.origin).toString();
};
