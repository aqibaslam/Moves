import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/clear-aligners-uk', disallow: ['/api/', '/admin', '/cms', '/login', '/book'] }],
    sitemap: 'https://movesuk.com/sitemap.xml',
  };
}
