// Palette taken from the Bush Buddies patch logo. Owners can override the accent live from the console.
export default {
  name: 'Bush Buddies',
  tagline: 'The Isle: Evrima community',
  logo: '/logo.png', // file lives in /public
  colors: {
    accent: '#2f5bff',      // royal blue from the patch border
    accentInk: '#ffffff',
    highlight: '#2bc4ec',   // cyan leaves
    bg: '#04060f',          // patch black
    panel: '#0a1024',
    line: '#1a2a63',
    text: '#eef3ff',
    muted: '#8d9bc4',
  },
  // Dinosaur heads on the patch double as the diet colours
  diet: { Carnivore: '#e0262b', Herbivore: '#7cc22a', Omnivore: '#f2c230', purple: '#8a52d6' },
}
