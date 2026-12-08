import { Platform } from 'react-native';

/** A two-colour background gradient as a style; browsers and phones name the property differently. */
export function gradient(angle: number, from: string, to: string, end = 100) {
  const image = `linear-gradient(${angle}deg, ${from} 0%, ${to} ${end}%)`;
  return Platform.OS === 'web' ? ({ backgroundImage: image } as object) : { experimental_backgroundImage: image };
}
