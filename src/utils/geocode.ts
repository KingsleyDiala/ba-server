/**
 * Geocode an address to latitude/longitude using OpenStreetMap Nominatim.
 * Free, no API key required. Rate limit: 1 request/second.
 */

type GeoResult = {
  latitude: number;
  longitude: number;
} | null;

// Nominatim rate limiting: max 1 request per second
let lastGeocodingRequest = 0;
async function throttleGeocoding() {
  const now = Date.now();
  const elapsed = now - lastGeocodingRequest;
  if (elapsed < 1100) {
    await new Promise(resolve => setTimeout(resolve, 1100 - elapsed));
  }
  lastGeocodingRequest = Date.now();
}

export async function geocodeAddress(
  address: string,
  postcode: string,
  city: string,
  country: string = "Germany"
): Promise<GeoResult> {
  try {
    const query = encodeURIComponent(`${address}, ${postcode} ${city}, ${country}`);
    const url = `https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1`;

    await throttleGeocoding();

    const response = await fetch(url, {
      headers: {
        "User-Agent": "BA-Fahrschule-Server/1.0",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) return null;

    const data = await response.json();

    if (data.length > 0) {
      return {
        latitude: parseFloat(data[0].lat),
        longitude: parseFloat(data[0].lon),
      };
    }

    return null;
  } catch (error) {
    console.error("Geocoding failed:", error);
    return null;
  }
}
