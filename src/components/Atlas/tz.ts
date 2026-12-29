// =============================================================================
// Where is the visitor, roughly? From the browser's IANA time zone only.
//
// No geolocation prompt, no IP lookup, nothing sent anywhere. A time zone
// places someone to within a country or a US-sized region, which is exactly
// the precision the atlas claims ("by your clock"). Coordinates are the
// zone's reference city; labels are what a person would call the area.
// =============================================================================

import type { LatLon } from './geo';

type Row = [lat: number, lon: number, label: string];

const ZONES: Record<string, Row> = {
  // Europe
  'Europe/London': [51.5, -0.1, 'the UK'],
  'Europe/Dublin': [53.3, -6.3, 'Ireland'],
  'Europe/Lisbon': [38.7, -9.1, 'Portugal'],
  'Europe/Madrid': [40.4, -3.7, 'Spain'],
  'Europe/Paris': [48.9, 2.4, 'France'],
  'Europe/Brussels': [50.8, 4.4, 'Belgium'],
  'Europe/Amsterdam': [52.4, 4.9, 'the Netherlands'],
  'Europe/Luxembourg': [49.6, 6.1, 'Luxembourg'],
  'Europe/Zurich': [47.4, 8.5, 'Switzerland'],
  'Europe/Berlin': [52.5, 13.4, 'Germany'],
  'Europe/Copenhagen': [55.7, 12.6, 'Denmark'],
  'Europe/Oslo': [59.9, 10.8, 'Norway'],
  'Europe/Stockholm': [59.3, 18.1, 'Sweden'],
  'Europe/Helsinki': [60.2, 24.9, 'Finland'],
  'Europe/Tallinn': [59.4, 24.8, 'Estonia'],
  'Europe/Riga': [56.9, 24.1, 'Latvia'],
  'Europe/Vilnius': [54.7, 25.3, 'Lithuania'],
  'Europe/Warsaw': [52.2, 21.0, 'Poland'],
  'Europe/Prague': [50.1, 14.4, 'Czechia'],
  'Europe/Vienna': [48.2, 16.4, 'Austria'],
  'Europe/Budapest': [47.5, 19.0, 'Hungary'],
  'Europe/Bratislava': [48.1, 17.1, 'Slovakia'],
  'Europe/Ljubljana': [46.1, 14.5, 'Slovenia'],
  'Europe/Zagreb': [45.8, 16.0, 'Croatia'],
  'Europe/Belgrade': [44.8, 20.5, 'Serbia'],
  'Europe/Sarajevo': [43.9, 18.4, 'Bosnia'],
  'Europe/Skopje': [42.0, 21.4, 'North Macedonia'],
  'Europe/Tirane': [41.3, 19.8, 'Albania'],
  'Europe/Sofia': [42.7, 23.3, 'Bulgaria'],
  'Europe/Bucharest': [44.4, 26.1, 'Romania'],
  'Europe/Athens': [38.0, 23.7, 'Greece'],
  'Europe/Rome': [41.9, 12.5, 'Italy'],
  'Europe/Malta': [35.9, 14.5, 'Malta'],
  'Europe/Istanbul': [41.0, 29.0, 'Turkey'],
  'Europe/Kyiv': [50.5, 30.5, 'Ukraine'],
  'Europe/Kiev': [50.5, 30.5, 'Ukraine'],
  'Europe/Minsk': [53.9, 27.6, 'Belarus'],
  'Europe/Moscow': [55.8, 37.6, 'western Russia'],
  'Europe/Chisinau': [47.0, 28.9, 'Moldova'],
  'Atlantic/Reykjavik': [64.1, -21.9, 'Iceland'],
  'Atlantic/Canary': [28.1, -15.4, 'the Canary Islands'],
  'Atlantic/Azores': [37.7, -25.7, 'the Azores'],

  // Americas
  'America/New_York': [40.7, -74.0, 'the US East Coast'],
  'America/Detroit': [42.3, -83.0, 'Michigan'],
  'America/Chicago': [41.9, -87.6, 'the US Midwest'],
  'America/Denver': [39.7, -105.0, 'the US Mountain zone'],
  'America/Boise': [43.6, -116.2, 'Idaho'],
  'America/Phoenix': [33.4, -112.1, 'Arizona'],
  'America/Los_Angeles': [34.1, -118.2, 'the US West Coast'],
  'America/Anchorage': [61.2, -149.9, 'Alaska'],
  'Pacific/Honolulu': [21.3, -157.9, 'Hawaii'],
  'America/Toronto': [43.7, -79.4, 'Ontario'],
  'America/Montreal': [45.5, -73.6, 'Quebec'],
  'America/Vancouver': [49.3, -123.1, 'British Columbia'],
  'America/Edmonton': [53.5, -113.5, 'Alberta'],
  'America/Regina': [50.4, -104.6, 'Saskatchewan'],
  'America/Winnipeg': [49.9, -97.1, 'Manitoba'],
  'America/Halifax': [44.6, -63.6, 'Nova Scotia'],
  'America/St_Johns': [47.6, -52.7, 'Newfoundland'],
  'America/Mexico_City': [19.4, -99.1, 'Mexico'],
  'America/Monterrey': [25.7, -100.3, 'northern Mexico'],
  'America/Tijuana': [32.5, -117.0, 'Baja California'],
  'America/Guatemala': [14.6, -90.5, 'Guatemala'],
  'America/El_Salvador': [13.7, -89.2, 'El Salvador'],
  'America/Tegucigalpa': [14.1, -87.2, 'Honduras'],
  'America/Managua': [12.1, -86.3, 'Nicaragua'],
  'America/Costa_Rica': [9.9, -84.1, 'Costa Rica'],
  'America/Panama': [9.0, -79.5, 'Panama'],
  'America/Bogota': [4.7, -74.1, 'Colombia'],
  'America/Lima': [-12.0, -77.0, 'Peru'],
  'America/Guayaquil': [-2.2, -79.9, 'Ecuador'],
  'America/Caracas': [10.5, -66.9, 'Venezuela'],
  'America/La_Paz': [-16.5, -68.1, 'Bolivia'],
  'America/Santiago': [-33.4, -70.7, 'Chile'],
  'America/Argentina/Buenos_Aires': [-34.6, -58.4, 'Argentina'],
  'America/Buenos_Aires': [-34.6, -58.4, 'Argentina'],
  'America/Montevideo': [-34.9, -56.2, 'Uruguay'],
  'America/Asuncion': [-25.3, -57.6, 'Paraguay'],
  'America/Sao_Paulo': [-23.5, -46.6, 'Brazil'],
  'America/Fortaleza': [-3.7, -38.5, 'northeast Brazil'],
  'America/Manaus': [-3.1, -60.0, 'the Amazon'],
  'America/Havana': [23.1, -82.4, 'Cuba'],
  'America/Santo_Domingo': [18.5, -69.9, 'the Dominican Republic'],
  'America/Puerto_Rico': [18.4, -66.1, 'Puerto Rico'],
  'America/Jamaica': [18.0, -76.8, 'Jamaica'],
  'America/Port_of_Spain': [10.7, -61.5, 'Trinidad'],

  // Africa and the Middle East
  'Africa/Cairo': [30.0, 31.2, 'Egypt'],
  'Africa/Johannesburg': [-26.2, 28.0, 'South Africa'],
  'Africa/Lagos': [6.5, 3.4, 'Nigeria'],
  'Africa/Nairobi': [-1.3, 36.8, 'Kenya'],
  'Africa/Casablanca': [33.6, -7.6, 'Morocco'],
  'Africa/Algiers': [36.7, 3.1, 'Algeria'],
  'Africa/Tunis': [36.8, 10.2, 'Tunisia'],
  'Africa/Tripoli': [32.9, 13.2, 'Libya'],
  'Africa/Accra': [5.6, -0.2, 'Ghana'],
  'Africa/Abidjan': [5.3, -4.0, 'Ivory Coast'],
  'Africa/Dakar': [14.7, -17.4, 'Senegal'],
  'Africa/Addis_Ababa': [9.0, 38.7, 'Ethiopia'],
  'Africa/Dar_es_Salaam': [-6.8, 39.3, 'Tanzania'],
  'Africa/Kampala': [0.3, 32.6, 'Uganda'],
  'Africa/Kigali': [-1.9, 30.1, 'Rwanda'],
  'Africa/Khartoum': [15.6, 32.5, 'Sudan'],
  'Africa/Luanda': [-8.8, 13.2, 'Angola'],
  'Africa/Kinshasa': [-4.3, 15.3, 'Congo'],
  'Africa/Maputo': [-25.9, 32.6, 'Mozambique'],
  'Africa/Harare': [-17.8, 31.0, 'Zimbabwe'],
  'Africa/Lusaka': [-15.4, 28.3, 'Zambia'],
  'Africa/Windhoek': [-22.6, 17.1, 'Namibia'],
  'Indian/Mauritius': [-20.2, 57.5, 'Mauritius'],
  'Indian/Reunion': [-21.1, 55.5, 'Reunion'],
  'Indian/Maldives': [4.2, 73.5, 'the Maldives'],
  'Asia/Dubai': [25.2, 55.3, 'the UAE'],
  'Asia/Muscat': [23.6, 58.6, 'Oman'],
  'Asia/Riyadh': [24.7, 46.7, 'Saudi Arabia'],
  'Asia/Qatar': [25.3, 51.5, 'Qatar'],
  'Asia/Bahrain': [26.2, 50.6, 'Bahrain'],
  'Asia/Kuwait': [29.4, 48.0, 'Kuwait'],
  'Asia/Tehran': [35.7, 51.4, 'Iran'],
  'Asia/Baghdad': [33.3, 44.4, 'Iraq'],
  'Asia/Jerusalem': [31.8, 35.2, 'Israel'],
  'Asia/Tel_Aviv': [32.1, 34.8, 'Israel'],
  'Asia/Amman': [31.9, 35.9, 'Jordan'],
  'Asia/Beirut': [33.9, 35.5, 'Lebanon'],
  'Asia/Damascus': [33.5, 36.3, 'Syria'],
  'Asia/Baku': [40.4, 49.9, 'Azerbaijan'],
  'Asia/Tbilisi': [41.7, 44.8, 'Georgia'],
  'Asia/Yerevan': [40.2, 44.5, 'Armenia'],

  // Central, South and Southeast Asia
  'Asia/Kabul': [34.5, 69.2, 'Afghanistan'],
  'Asia/Karachi': [24.9, 67.0, 'Pakistan'],
  'Asia/Tashkent': [41.3, 69.2, 'Uzbekistan'],
  'Asia/Samarkand': [39.7, 66.9, 'Uzbekistan'],
  'Asia/Almaty': [43.2, 76.9, 'Kazakhstan'],
  'Asia/Bishkek': [42.9, 74.6, 'Kyrgyzstan'],
  'Asia/Dushanbe': [38.6, 68.8, 'Tajikistan'],
  'Asia/Ashgabat': [37.9, 58.4, 'Turkmenistan'],
  'Asia/Kolkata': [22.6, 88.4, 'India'],
  'Asia/Calcutta': [22.6, 88.4, 'India'],
  'Asia/Colombo': [6.9, 79.9, 'Sri Lanka'],
  'Asia/Kathmandu': [27.7, 85.3, 'Nepal'],
  'Asia/Katmandu': [27.7, 85.3, 'Nepal'],
  'Asia/Dhaka': [23.8, 90.4, 'Bangladesh'],
  'Asia/Thimphu': [27.5, 89.6, 'Bhutan'],
  'Asia/Yangon': [16.8, 96.2, 'Myanmar'],
  'Asia/Rangoon': [16.8, 96.2, 'Myanmar'],
  'Asia/Bangkok': [13.8, 100.5, 'Thailand'],
  'Asia/Ho_Chi_Minh': [10.8, 106.7, 'Vietnam'],
  'Asia/Saigon': [10.8, 106.7, 'Vietnam'],
  'Asia/Phnom_Penh': [11.6, 104.9, 'Cambodia'],
  'Asia/Vientiane': [17.9, 102.6, 'Laos'],
  'Asia/Jakarta': [-6.2, 106.8, 'Indonesia'],
  'Asia/Makassar': [-5.1, 119.4, 'eastern Indonesia'],
  'Asia/Jayapura': [-2.5, 140.7, 'Papua'],
  'Asia/Kuala_Lumpur': [3.1, 101.7, 'Malaysia'],
  'Asia/Singapore': [1.4, 103.8, 'Singapore'],
  'Asia/Manila': [14.6, 121.0, 'the Philippines'],
  'Asia/Brunei': [4.9, 114.9, 'Brunei'],

  // East Asia and northern Asia
  'Asia/Hong_Kong': [22.3, 114.2, 'Hong Kong'],
  'Asia/Macau': [22.2, 113.5, 'Macau'],
  'Asia/Taipei': [25.0, 121.6, 'Taiwan'],
  'Asia/Shanghai': [31.2, 121.5, 'China'],
  'Asia/Chongqing': [29.6, 106.5, 'China'],
  'Asia/Urumqi': [43.8, 87.6, 'western China'],
  'Asia/Seoul': [37.6, 127.0, 'South Korea'],
  'Asia/Pyongyang': [39.0, 125.8, 'North Korea'],
  'Asia/Tokyo': [35.7, 139.7, 'Japan'],
  'Asia/Ulaanbaatar': [47.9, 106.9, 'Mongolia'],
  'Asia/Yekaterinburg': [56.8, 60.6, 'the Urals'],
  'Asia/Omsk': [55.0, 73.4, 'Siberia'],
  'Asia/Novosibirsk': [55.0, 82.9, 'Siberia'],
  'Asia/Krasnoyarsk': [56.0, 92.9, 'Siberia'],
  'Asia/Irkutsk': [52.3, 104.3, 'Siberia'],
  'Asia/Yakutsk': [62.0, 129.7, 'eastern Siberia'],
  'Asia/Vladivostok': [43.1, 131.9, 'the Russian Far East'],
  'Asia/Magadan': [59.6, 150.8, 'the Russian Far East'],
  'Asia/Kamchatka': [53.0, 158.6, 'Kamchatka'],

  // Oceania
  'Australia/Sydney': [-33.9, 151.2, 'New South Wales'],
  'Australia/Melbourne': [-37.8, 145.0, 'Victoria'],
  'Australia/Brisbane': [-27.5, 153.0, 'Queensland'],
  'Australia/Perth': [-31.9, 115.9, 'Western Australia'],
  'Australia/Adelaide': [-34.9, 138.6, 'South Australia'],
  'Australia/Darwin': [-12.5, 130.8, 'the Northern Territory'],
  'Australia/Hobart': [-42.9, 147.3, 'Tasmania'],
  'Pacific/Auckland': [-36.8, 174.8, 'New Zealand'],
  'Pacific/Fiji': [-18.1, 178.4, 'Fiji'],
  'Pacific/Port_Moresby': [-9.4, 147.2, 'Papua New Guinea'],
  'Pacific/Guam': [13.5, 144.8, 'Guam'],
  'Pacific/Noumea': [-22.3, 166.4, 'New Caledonia'],
  'Pacific/Tongatapu': [-21.1, -175.2, 'Tonga'],
  'Pacific/Apia': [-13.8, -171.8, 'Samoa'],
  'Pacific/Tahiti': [-17.5, -149.6, 'Tahiti'],
};

export interface Located {
  pos: LatLon;
  // Short description for prose: "Sweden", "the US East Coast".
  label: string;
  zone: string;
  // False when we only had a UTC offset to go on.
  known: boolean;
}

export function locateByTimeZone(): Located {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    zone = '';
  }
  const row = ZONES[zone];
  if (row) {
    return { pos: { lat: row[0], lon: row[1] }, label: row[2], zone, known: true };
  }
  // Unknown or generic zone: the UTC offset still pins the longitude to a
  // 15-degree band. Latitude is a guess at the populated middle.
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  const lon = Math.max(-180, Math.min(180, offsetHours * 15));
  return { pos: { lat: 30, lon }, label: 'your time zone', zone: zone || 'UTC', known: false };
}
