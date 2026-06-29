// Selectable regions — all operators with live vehicle positions on the
// GTFS Sweden 3 Realtime product. Codes must match the backend's OPERATORS list.
// `center` is [lng, lat] of the region's main city, used to fly the map there.
export const OPERATORS = [
  { code: 'blekinge', name: 'Blekinge (Karlskrona)', center: [15.59, 56.16] },
  { code: 'dt', name: 'Dalarna (Falun)', center: [15.63, 60.61] },
  { code: 'gotland', name: 'Gotland (Visby)', center: [18.29, 57.64] },
  { code: 'xt', name: 'Gävleborg (Gävle)', center: [17.14, 60.67] },
  { code: 'jlt', name: 'Jönköping', center: [14.16, 57.78] },
  { code: 'klt', name: 'Kalmar', center: [16.36, 56.66] },
  { code: 'krono', name: 'Kronoberg (Växjö)', center: [14.81, 56.88] },
  { code: 'skane', name: 'Skåne (Malmö)', center: [13.0, 55.6] },
  { code: 'sl', name: 'Stockholm (SL)', center: [18.07, 59.33] },
  { code: 'ul', name: 'Uppsala', center: [17.64, 59.86] },
  { code: 'varm', name: 'Värmland (Karlstad)', center: [13.5, 59.38] },
  { code: 'dintur', name: 'Västernorrland (Sundsvall)', center: [17.31, 62.39] },
  { code: 'vastmanland', name: 'Västmanland (Västerås)', center: [16.55, 59.61] },
  { code: 'orebro', name: 'Örebro', center: [15.21, 59.27] },
  { code: 'otraf', name: 'Östergötland (Linköping)', center: [15.62, 58.41] },
] as const
