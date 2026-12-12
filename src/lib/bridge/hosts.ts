export const parallaxHosts = [
  'https://parallax.ttrpg.tools',
  ...(import.meta.env.DEV ? ['http://parallax.localhost', 'https://parallax.localhost'] : []),
];
