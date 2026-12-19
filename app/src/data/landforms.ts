/** Main landforms of today's world, as labels: [name, kind, lon, lat, size 1-3]. Kinds: m mountains, d desert (hot or cold), f forest, g grassland / savanna, t tundra.
 *  They are fixed in time, so they are shown for the mid-Holocene onwards (from 3000 BC, when the Sahara had dried and forests and steppes had settled),
 *  mountain ranges for every era. */
export type Landform = [name: string, kind: 'm' | 'd' | 'f' | 'g' | 't', lon: number, lat: number, size: 1 | 2 | 3];
export const LANDFORM_START = -3000;
export const LANDFORMS: Landform[] = [
  ['Himalaya', 'm', 85, 28.2, 3], ['Andes', 'm', -69, -24, 3], ['Rocky Mountains', 'm', -112, 47, 3], ['Alps', 'm', 10, 46.6, 2], ['Urals', 'm', 59.5, 58, 2],
  ['Caucasus', 'm', 44, 42.6, 2], ['Atlas', 'm', -5, 32, 2], ['Appalachians', 'm', -80.5, 38, 2], ['Tian Shan', 'm', 79, 42, 2], ['Altai', 'm', 88, 49, 2],
  ['Karakoram', 'm', 76.5, 35.8, 2], ['Ethiopian Highlands', 'm', 38, 9.5, 2], ['Hindu Kush', 'm', 70, 35.5, 1], ['Zagros', 'm', 49, 33, 1], ['Carpathians', 'm', 24.5, 47, 1],
  ['Pyrenees', 'm', 0.5, 42.7, 1], ['Drakensberg', 'm', 29, -29, 1], ['Great Dividing Range', 'm', 148.5, -31, 1], ['Scandinavian Mountains', 'm', 12.5, 63, 1],
  ['Sierra Nevada', 'm', -119, 37.5, 1], ['Cascades', 'm', -121.7, 45, 1], ['Sierra Madre', 'm', -105, 25, 1], ['Kunlun', 'm', 85, 36.3, 1], ['Taurus', 'm', 34, 37.2, 1],
  ['Pamir', 'm', 73, 38.5, 1], ['Western Ghats', 'm', 75.5, 15, 1], ['Southern Alps', 'm', 170.5, -43.5, 1], ['Alaska Range', 'm', -150, 63, 1],
  ['Verkhoyansk Range', 'm', 130, 66, 1], ['Qinling', 'm', 108, 34, 1], ['Balkans', 'm', 23, 42.8, 1],
  ['Sahara', 'd', 12, 24, 3], ['Arabian Desert', 'd', 47, 22, 3], ['Gobi', 'd', 105, 43, 3], ['Australian Deserts', 'd', 130, -25.5, 3], ['Antarctic Polar Desert', 'd', 0, -80, 3],
  ['Kalahari', 'd', 22, -23, 2], ['Taklamakan', 'd', 83, 39, 2], ['Sonoran & Chihuahuan Deserts', 'd', -108, 30, 2], ['Patagonian Desert', 'd', -69, -44, 2],
  ['Namib', 'd', 15, -23, 1], ['Thar', 'd', 71, 27, 1], ['Karakum', 'd', 60, 40, 1], ['Kyzylkum', 'd', 63.5, 42.5, 1], ['Syrian Desert', 'd', 40, 33, 1],
  ['Great Basin', 'd', -117, 40, 1], ['Atacama', 'd', -69.5, -23.5, 1], ['Dasht-e Kavir', 'd', 55, 33, 1],
  ['Amazon Rainforest', 'f', -62, -4, 3], ['Congo Rainforest', 'f', 22, 0, 3], ['Siberian Taiga', 'f', 100, 60, 3], ['Canadian Boreal Forest', 'f', -95, 53, 3],
  ['Eastern Deciduous Forest', 'f', -83, 37, 2], ['Borneo Rainforest', 'f', 114, 1, 1], ['New Guinea Rainforest', 'f', 141, -5, 1], ['Central European Forests', 'f', 18, 50.5, 1],
  ['Pacific Temperate Rainforest', 'f', -124, 50, 1], ['Valdivian Forest', 'f', -73, -41, 1], ['Subtropical Forests of China', 'f', 112, 28, 1], ['Atlantic Forest', 'f', -45, -22, 1],
  ['Fennoscandian Taiga', 'f', 26, 63, 1], ['Guinean Forests', 'f', -2, 6.2, 1],
  ['Great Plains', 'g', -100, 41, 3], ['Eurasian Steppe', 'g', 62, 50, 3], ['Pampas', 'g', -62, -34, 2], ['Sahel', 'g', 5, 14, 2], ['East African Savanna', 'g', 36, -3, 2],
  ['Cerrado', 'g', -50, -14, 2], ['Mongolian Steppe', 'g', 110, 47.5, 2], ['Llanos', 'g', -68, 7, 1], ['Southern African Savanna', 'g', 25, -16, 1], ['Pontic Steppe', 'g', 35, 48, 1],
  ['Northern Australian Savanna', 'g', 133, -17, 1], ['Canadian Prairies', 'g', -108, 52, 1],
  ['Siberian Tundra', 't', 105, 71, 3], ['Canadian Arctic Tundra', 't', -100, 68, 3], ['Alaskan Tundra', 't', -158, 68, 2], ['Tibetan Alpine Steppe', 't', 90, 33, 2], ['Fennoscandian Tundra', 't', 24, 69.5, 1],
];
