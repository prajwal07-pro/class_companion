export function getCampusCenter(env: ImportMetaEnv): [number, number] {
  const lat = Number(env.VITE_CAMPUS_LATITUDE);
  const lng = Number(env.VITE_CAMPUS_LONGITUDE);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
    ? [lat, lng]
    : [12.9716, 77.5946];
}
