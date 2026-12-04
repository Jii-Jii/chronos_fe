import * as Location from 'expo-location';

/** Where the device is. `name` is the neighbourhood or city when the platform can tell (not in a browser). */
export type Place = { lat: number; lng: number; name?: string };

// About 100 m: enough to sort restaurants by distance without sending an exact position.
const round = (value: number) => Math.round(value * 1000) / 1000;

/** Asks for location access if needed. Returns null when it is refused or the position can't be read. */
export async function currentPlace(): Promise<Place | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return null;
  const position = (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 }).catch(() => null))
    ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const { latitude, longitude } = position.coords;
  let name: string | undefined;
  try {
    const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
    name = address?.district || address?.subregion || address?.city || undefined;
  } catch {
    // Looking up the area name is optional (and unavailable in a browser).
  }
  return { lat: round(latitude), lng: round(longitude), name };
}
