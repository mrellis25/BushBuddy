// Edit freely. Check the roster after each Evrima patch.
export const SPECIES = {
  Carnivore: ['Tyrannosaurus', 'Carnotaurus', 'Ceratosaurus', 'Dilophosaurus', 'Herrerasaurus', 'Deinosuchus', 'Pteranodon'],
  Herbivore: ['Stegosaurus', 'Tenontosaurus', 'Diabloceratops', 'Maiasaura', 'Pachycephalosaurus', 'Dryosaurus', 'Hypsilophodon'],
  Omnivore: ['Omniraptor', 'Troodon', 'Gallimimus', 'Beipiaosaurus'],
}
export const ALL_SPECIES = Object.values(SPECIES).flat()
export const dietOf = (s) => Object.keys(SPECIES).find((d) => SPECIES[d].includes(s))
// Rename to the area names your server actually uses.
export const REGIONS = ['North West', 'North', 'North East', 'West', 'Central', 'East', 'South West', 'South', 'South East']
export const GROWTH = ['Hatchling', 'Juvenile', 'Sub-adult', 'Adult']
export const DEFAULT_SETTINGS = {
  siteName: '', accent: '', logoUrl: '', announcement: '', inviteUrl: '', approvalRequired: true,
  modules: { checkins: true, directory: true, territory: true, liveIntel: true },
}
