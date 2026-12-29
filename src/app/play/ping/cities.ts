// Well known cities for the daily pairs. Spread across every inhabited
// continent so a day can hold a hop across a sea and a hop across the world.
// Coordinates are the city centre, rounded to two decimals.

export interface City {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export const CITIES: City[] = [
  // Europe
  { name: 'Stockholm', country: 'Sweden', lat: 59.33, lon: 18.07 },
  { name: 'London', country: 'United Kingdom', lat: 51.51, lon: -0.13 },
  { name: 'Paris', country: 'France', lat: 48.86, lon: 2.35 },
  { name: 'Berlin', country: 'Germany', lat: 52.52, lon: 13.41 },
  { name: 'Madrid', country: 'Spain', lat: 40.42, lon: -3.7 },
  { name: 'Rome', country: 'Italy', lat: 41.9, lon: 12.5 },
  { name: 'Amsterdam', country: 'Netherlands', lat: 52.37, lon: 4.9 },
  { name: 'Lisbon', country: 'Portugal', lat: 38.72, lon: -9.14 },
  { name: 'Warsaw', country: 'Poland', lat: 52.23, lon: 21.01 },
  { name: 'Athens', country: 'Greece', lat: 37.98, lon: 23.73 },
  { name: 'Dublin', country: 'Ireland', lat: 53.35, lon: -6.26 },
  { name: 'Helsinki', country: 'Finland', lat: 60.17, lon: 24.94 },
  { name: 'Reykjavik', country: 'Iceland', lat: 64.15, lon: -21.94 },
  { name: 'Istanbul', country: 'Turkey', lat: 41.01, lon: 28.98 },
  { name: 'Moscow', country: 'Russia', lat: 55.76, lon: 37.62 },
  // Asia
  { name: 'Tokyo', country: 'Japan', lat: 35.68, lon: 139.69 },
  { name: 'Seoul', country: 'South Korea', lat: 37.57, lon: 126.98 },
  { name: 'Beijing', country: 'China', lat: 39.9, lon: 116.4 },
  { name: 'Shanghai', country: 'China', lat: 31.23, lon: 121.47 },
  { name: 'Hong Kong', country: 'China', lat: 22.32, lon: 114.17 },
  { name: 'Taipei', country: 'Taiwan', lat: 25.03, lon: 121.57 },
  { name: 'Singapore', country: 'Singapore', lat: 1.35, lon: 103.82 },
  { name: 'Bangkok', country: 'Thailand', lat: 13.76, lon: 100.5 },
  { name: 'Jakarta', country: 'Indonesia', lat: -6.21, lon: 106.85 },
  { name: 'Manila', country: 'Philippines', lat: 14.6, lon: 120.98 },
  { name: 'Mumbai', country: 'India', lat: 19.08, lon: 72.88 },
  { name: 'Delhi', country: 'India', lat: 28.61, lon: 77.21 },
  { name: 'Kathmandu', country: 'Nepal', lat: 27.72, lon: 85.32 },
  { name: 'Dhaka', country: 'Bangladesh', lat: 23.81, lon: 90.41 },
  { name: 'Karachi', country: 'Pakistan', lat: 24.86, lon: 67.01 },
  { name: 'Tehran', country: 'Iran', lat: 35.69, lon: 51.39 },
  { name: 'Dubai', country: 'United Arab Emirates', lat: 25.2, lon: 55.27 },
  { name: 'Tel Aviv', country: 'Israel', lat: 32.09, lon: 34.78 },
  { name: 'Ulaanbaatar', country: 'Mongolia', lat: 47.92, lon: 106.92 },
  // Africa
  { name: 'Cairo', country: 'Egypt', lat: 30.04, lon: 31.24 },
  { name: 'Lagos', country: 'Nigeria', lat: 6.52, lon: 3.38 },
  { name: 'Nairobi', country: 'Kenya', lat: -1.29, lon: 36.82 },
  { name: 'Johannesburg', country: 'South Africa', lat: -26.2, lon: 28.05 },
  { name: 'Cape Town', country: 'South Africa', lat: -33.93, lon: 18.42 },
  { name: 'Casablanca', country: 'Morocco', lat: 33.57, lon: -7.59 },
  { name: 'Addis Ababa', country: 'Ethiopia', lat: 9.03, lon: 38.74 },
  { name: 'Dakar', country: 'Senegal', lat: 14.69, lon: -17.44 },
  // North America
  { name: 'New York', country: 'United States', lat: 40.71, lon: -74.01 },
  { name: 'Los Angeles', country: 'United States', lat: 34.05, lon: -118.24 },
  { name: 'Chicago', country: 'United States', lat: 41.88, lon: -87.63 },
  { name: 'San Francisco', country: 'United States', lat: 37.77, lon: -122.42 },
  { name: 'Seattle', country: 'United States', lat: 47.61, lon: -122.33 },
  { name: 'Miami', country: 'United States', lat: 25.76, lon: -80.19 },
  { name: 'Anchorage', country: 'United States', lat: 61.22, lon: -149.9 },
  { name: 'Honolulu', country: 'United States', lat: 21.31, lon: -157.86 },
  { name: 'Toronto', country: 'Canada', lat: 43.65, lon: -79.38 },
  { name: 'Vancouver', country: 'Canada', lat: 49.28, lon: -123.12 },
  { name: 'Mexico City', country: 'Mexico', lat: 19.43, lon: -99.13 },
  // South America
  { name: 'São Paulo', country: 'Brazil', lat: -23.55, lon: -46.63 },
  { name: 'Rio de Janeiro', country: 'Brazil', lat: -22.91, lon: -43.17 },
  { name: 'Buenos Aires', country: 'Argentina', lat: -34.6, lon: -58.38 },
  { name: 'Lima', country: 'Peru', lat: -12.05, lon: -77.04 },
  { name: 'Bogotá', country: 'Colombia', lat: 4.71, lon: -74.07 },
  { name: 'Santiago', country: 'Chile', lat: -33.45, lon: -70.67 },
  // Oceania
  { name: 'Sydney', country: 'Australia', lat: -33.87, lon: 151.21 },
  { name: 'Melbourne', country: 'Australia', lat: -37.81, lon: 144.96 },
  { name: 'Perth', country: 'Australia', lat: -31.95, lon: 115.86 },
  { name: 'Auckland', country: 'New Zealand', lat: -36.85, lon: 174.76 },
  { name: 'Suva', country: 'Fiji', lat: -18.14, lon: 178.44 },
];
