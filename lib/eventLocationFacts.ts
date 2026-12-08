import { eventAddressRegion, normalizeEventCity } from './eventLocations';

/** Equivalent published city names for metadata; never changes the event city. */
export function eventCityNames(value: string): string[] {
  const city = normalizeEventCity(value);
  if (city === 'Bengaluru') return ['Bengaluru', 'Bangalore'];
  if (city === 'Gurugram') return ['Gurugram', 'Gurgaon'];
  if (city === 'Delhi' || city === 'New Delhi') return ['Delhi', 'New Delhi'];
  return city ? [city] : [];
}

function isLocationPlaceholder(value: string): boolean {
  const text = value.normalize('NFKC').replace(/\s+/g, ' ').trim().replace(/[.!\s]+$/g, '');
  // Match whole notices so real names such as "Unknown Coffee House" survive.
  return [
    /^(?:tba|tbd|unknown|to be (?:announced|confirmed))$/i,
    /^register to (?:see|view)(?: (?:the )?(?:address|venue|location))?$/i,
    /^(?:venue|location|address) (?:(?:will|to) be )?(?:revealed|announced|confirmed)(?: soon)?$/i,
    /^(?:(?:venue|location|address) (?:(?:will|to) be )?)?(?:revealed|shared|provided) (?:after|on|upon) (?:registration|approval)$/i,
  ].some(pattern => pattern.test(text));
}

/** A city or withheld-location notice is neither a venue name nor a street.
 * Keep any more detailed published location verbatim, without guessing facts. */
export function publishedEventLocation(value: string | null | undefined, city: string): string | null {
  const text = value?.trim();
  if (!text || isLocationPlaceholder(text)) return null;
  const segments = text.split(',').map(part => part.trim()).filter(Boolean);
  const cities = eventCityNames(city).map(name => name.toLowerCase());
  const region = eventAddressRegion(city)?.toLowerCase();
  // City normalization also maps neighbourhoods to Chennai. Those are useful
  // published location details, so compare actual city names here instead.
  const isCity = (part: string) => cities.includes(part.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase());
  const isCitySuffix = (part: string) => isCity(part) || part.toLowerCase() === region || part.toLowerCase() === 'india';
  if (segments.length && (isCity(segments[0]) || isLocationPlaceholder(segments[0]))
    && segments.slice(1).every(isCitySuffix)) return null;
  return text;
}
