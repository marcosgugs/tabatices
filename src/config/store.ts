export const storeConfig = {
  name: 'Tabatices',
  siteUrl: 'https://tabatices.art',
  whatsappNumber: '5511982458010',
  instagramHandle: 'tabatices.art',
  tiktokHandle: 'tabatices.art',
  pixDiscountPercent: 5,
  customerCardFeesPercentByInstallmentCount: [0, 6.09, 7.01, 7.91, 8.8],
  customArtFee: 30,
  itemCostsByCategory: {
    notebook: { product: 39, bag: 1.44, box: 2 },
    decor: { product: 25 },
  },
  orderCosts: { shippingLabel: 1, tissuePaper: 0.6, supplies: 1 },
  extraProductionDays: 2,
  customProductExtraProductionDays: 3,
  productionBacklog: { bookedUntil: '2026-12-24', startsAfter: '2026-12-26' },
  shippingQuoteUrl: 'https://tabatices-frete.tabata-91e.workers.dev/quote',
  supabase: {
    url: 'https://ulfstxohfdteqkyreuyd.supabase.co',
    publishableKey: 'sb_publishable_zips9rpcJWUi52tqkXrOZw_CBgxmNA_',
  },
  shippingBox: {
    sizes: [
      { maxItemCount: 2, length: 27, width: 17, height: 3.5 },
      { maxItemCount: 7, length: 27, width: 17.5, height: 9 },
    ],
    weightsInKgByItemCount: [0.508, 0.77, 0.97, 1.17, 1.67, 1.87, 2.07],
  },
  pickup: {
    location: 'Bosque dos Eucaliptos',
    city: 'São José dos Campos',
    state: 'SP',
    eligibleCities: ['São José dos Campos', 'Jacareí', 'Taubaté'],
  },
  shippingRegions: [
    { name: 'São Paulo', states: ['SP'], fee: 20 },
    { name: 'Sudeste', states: ['RJ', 'MG', 'ES'], fee: 25 },
    { name: 'Sul', states: ['PR', 'SC', 'RS'], fee: 28 },
    { name: 'Centro-Oeste', states: ['DF', 'GO', 'MT', 'MS'], fee: 32 },
    { name: 'Nordeste', states: ['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'], fee: 38 },
    { name: 'Norte', states: ['TO', 'PA', 'AP', 'AM', 'RR', 'AC', 'RO'], fee: 45 },
  ],
}
