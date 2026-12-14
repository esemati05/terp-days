// styles.js: how each UMD building looks. Most of campus is Georgian red brick with cream trim and slate roofs;
// named buildings override that here. Keys are regexes matched against the OSM building name.
// win: 0 = Georgian sash windows, 1 = modern glazing. tex: 0 = brick, 1 = smooth/stone. pitch: roof guess when
// OSM has no roof tag ('hipped' | 'gabled' | null). flat: never pitch.
export const DEFAULT_STYLE = { win: 0, tex: 0, pitch: 'hipped' };

export const STYLES = [
  [/McKeldin Library/i, { pitch: null, lv: 4, mansard: [4.0, 7], stoneFloors: 1, bandFloor: 3 }], // photos: stone ground storey, white band under the top floor, slate hip roof
  [/Jimenez/i, { pitch: null, h: 12.6, lv: 3, mansard: [4.6, 5.5], eaveOverride: true }], // photo: 3 storeys, slate roof with dormers
  [/Edward St\.? ?John|Learning and Teaching/i, { win: 1, wall: '#a35a43', flat: true }],
  [/Hornbake/i, { flat: true, wall: '#94503a' }],
  [/Biology.?Psychology|Bio.?Psych|Biosciences Research/i, { win: 1, wall: '#9c5440', flat: true }],
  [/Microbiology/i, {}],
  [/Stamp Student Union/i, { flat: true }],
  [/Armory/i, { flat: true, wall: '#8f4433' }],
  [/H\.? ?J\.? Patterson/i, {}],
  [/Iribe|Physical Sciences|Brendan|A\. James Clark Hall|Edward St/i, { win: 1, flat: true }],
  [/Garage|Parking/i, { tex: 1, wall: '#b7ada0', flat: true, win: 1 }],
  [/Stadium|Xfinity|Field House/i, { tex: 1, wall: '#c7bfb3', flat: true, win: 1 }],
];

export function styleFor(b) {
  const name = b.name || '';
  for (const [re, st] of STYLES) if (re.test(name)) return { ...DEFAULT_STYLE, ...st };
  if (['house', 'detached', 'garage', 'shed'].includes(b.kind)) return { ...DEFAULT_STYLE, pitch: 'gabled' };
  if (b.kind === 'parking' || b.kind === 'garages') return { ...DEFAULT_STYLE, tex: 1, wall: '#b7ada0', flat: true, win: 1 };
  return DEFAULT_STYLE;
}
