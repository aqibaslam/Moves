import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: 'https://movesuk.com/clear-aligners-uk', changeFrequency: 'weekly', priority: 1 }];
}
