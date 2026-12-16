import { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Feira.Casa',
    short_name: 'Feira.Casa',
    description: 'Conectando o frescor da feira diretamente à sua mesa.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0e6b17',
    icons: [
      {
        src: '/icon-512x512.png',
        sizes: '40x40',
        type: 'image/png',
      },
    ],
  }
}
