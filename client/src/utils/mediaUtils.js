export const resolveMediaUrl = (url) => {
  if (!url) return '';
  if (typeof url !== 'string') return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  ) {
    return url;
  }
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  const backendBase = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
  return `${backendBase}${cleanPath}`;
};
