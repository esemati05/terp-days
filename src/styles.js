// styles.js: how each UMD building looks. Most of campus is Georgian red brick with cream trim and slate roofs;
// named buildings override that here. Keys are regexes matched against the OSM building name.
// win: 0 = Georgian sash windows, 1 = modern glazing. tex: 0 = brick, 1 = smooth/stone. pitch: roof guess when
// OSM has no roof tag ('hipped' | 'gabled' | null). flat: never pitch.
export const DEFAULT_STYLE = { win: 0, tex: 0, pitch: 'hipped' };

export const STYLES = [
  [/McKeldin Library/i, { pitch: null, lv: 4, stoneFloors: 1, bandFloor: 3 }], // photos: stone ground storey, white band under the top floor; roofs from LiDAR wings (slate ring, flat core)
  [/Jimenez/i, { pitch: null, lv: 3 }], // photo: 3 storeys under a slate roof with dormers (roof from LiDAR wings)
  [/Edward St\.? ?John|Learning and Teaching/i, { hidden: true }], // opened 2017, newer than the LiDAR: modelled by hand from the photo and the site plan (umd.js esj)
  [/Stadium Building Upper Deck/i, { hidden: true }],  // the upper deck is part of the bowl in gameday.js
  [/Hornbake/i, { flat: true, wall: '#94503a', flatWings: true }],
  [/Biology.?Psychology|Bio.?Psych|Biosciences Research/i, { win: 1, wall: '#9c5440', flat: true }],
  [/Microbiology/i, {}],
  [/Stamp Student Union/i, { flat: true }],
  [/Armory/i, { wall: '#8f4433', roof: '#a7a9a7' }], // big light-grey metal gable over the drill hall (Google Earth)
  // H.J. Patterson (photo of the east front + LiDAR): the open portico was mapped as part of the footprint, so the
  // footprint drops it; a taller central block (cupola, arched dormers) between lower hipped wings.
  [/H\.? ?J\.? Patterson/i, { lv: 3, ring: [-56.5, -25.8, -55.6, -25.8, -55.4, -17.5, -55.2, -3.0, -55.3, 23.6, -58.8, 23.7, -58.8, 24.6, -69.6, 24.8, -69.6, 23.5, -73.5, 23.6, -73.5, 22.7, -77.2, 22.8, -77.1, 23.8, -114.8, 24.6, -114.8, 23.5, -118.4, 23.6, -118.4, 24.6, -122.3, 24.7, -122.2, 26.3, -125.0, 26.7, -132.7, 26.5, -132.8, 25.1, -136.5, 25.1, -137.4, -10.2, -120.1, -10.5, -119.8, -3.4, -112.8, -3.2, -112.7, 3.3, -77.2, 2.6, -77.1, 9.4, -73.4, 9.3, -74.5, 6.1, -74.8, -43.2, -56.9, -43.6],
    wings: [[-65.05, -12.0, 0, 1, 30, 19.6, 14.0, 4.6, 3, 3.6], [-65.6, -35.3, 0, 1, 16.6, 18.6, 10.6, 4.4, 1, 0], [-65.0, 13.3, 0, 1, 20.6, 19.4, 10.6, 4.4, 1, 0],
            [-104.5, 13.6, 1, 0, 59, 20.4, 10.6, 4.4, 1, 0], [-128.7, 7.8, 0, 1, 36, 17.4, 10.6, 4.4, 1, 0]] }],
  // Chincoteague Hall (photo): the portico was mapped into the footprint; one hipped block, three storeys, dormers
  [/Chincoteague/i, { lv: 3, bandFloor: 1, ring: [-199.6, 189.1, -158.1, 189.1, -158.1, 203.8, -199.6, 203.8], wings: [[-178.85, 196.45, -1, 0, 41.5, 14.7, 12.6, 4.2, 1, 0]] }],
  [/Administration Building/i, { roof: '#7bb0a1', forceRoof: [1, 4.2] }], // green copper hip roofs over every wing (Google Earth)
  // Pyon-Chen and Johnson-Whittle (opened 2023, after the 2014 LiDAR, so no LiDAR roofs): white panel halls with tall
  // slot windows, seven storeys. Pyon-Chen's footprint is split where the covered passage runs through it to La Plata
  // (the floors above the passage are built in landmarks/umd.js pyonChen).
  [/Pyon.?Chen/i, { win: 3, tex: 1, wall: '#eeeeea', flat: true, noWings: true, h: 22.5, lv: 7, rings: [[-213.2, -542.5, -213.2, -540.9, -239.7, -540.8, -239.6, -524.9, -241.2, -524.9, -241.1, -518.1, -242.7, -518.1, -242.7, -513, -247.9, -513, -247.9, -514.2, -253.8, -514.2, -253.9, -547.3, -253, -547.3, -253, -554.8, -248.9, -554.8, -248.9, -555.5, -213, -555.6], [-176, -554.8, -171.4, -554.8, -170.7, -510.4, -176.7, -510.4, -176.7, -509.1, -181.8, -509.1, -181.8, -514.4, -183.4, -514.4, -183.4, -521.2, -185.2, -521.2, -185.2, -541, -193.3, -540.9, -193.3, -555.6, -176, -555.7]] }],
  [/Johnson.?Whittle/i, { win: 3, tex: 1, wall: '#eeeeea', flat: true, noWings: true, h: 22.5, lv: 7 }],
  // Yahentamitsi (2022): a two-storey glass pavilion under a big dark overhanging roof (roof and brick entrance block in umd.js)
  [/Yahentamitsi/i, { win: 2, tex: 1, wall: '#3a3f45', flat: true, noWings: true, h: 10.5, lv: 2 }],
  [/Iribe|Brendan/i, { win: 2, tex: 1, wall: '#d7dadc', flat: true, noWings: true }], // photos: glass curtain walls with white metal bands
  [/Physical Sciences|A\. James Clark Hall|Edward St/i, { win: 1, flat: true, noWings: true }],
  [/Garage|Parking/i, { tex: 1, wall: '#b7ada0', flat: true, win: 1 }],
  [/Xfinity Center/i, { tex: 0, wall: '#9a5a44', win: 1 }],  // brick and glass arena; roof massing from the LiDAR
  [/Stadium|Field House/i, { tex: 1, wall: '#c7bfb3', flat: true, win: 1 }],
];

// unnamed duplicates of buildings modelled by hand (OSM maps ESJ twice: the named outline and an unnamed copy)
const HIDDEN_IDS = new Set(['w697457105', 'w980371045', 'w1183444263']); // ESJ duplicate; the stadium shell and a stand block (the bowl is built in gameday.js)
export function styleFor(b) {
  if (b.style) return { ...DEFAULT_STYLE, ...b.style };   // set on the building itself (landmarks/knox.js)
  if (HIDDEN_IDS.has(b.id)) return { ...DEFAULT_STYLE, hidden: true };
  const name = b.name || '';
  for (const [re, st] of STYLES) if (re.test(name)) return { ...DEFAULT_STYLE, ...st };
  if (['house', 'detached', 'garage', 'shed'].includes(b.kind)) return { ...DEFAULT_STYLE, pitch: 'gabled' };
  if (b.kind === 'parking' || b.kind === 'garages') return { ...DEFAULT_STYLE, tex: 1, wall: '#b7ada0', flat: true, win: 1 };
  return DEFAULT_STYLE;
}
