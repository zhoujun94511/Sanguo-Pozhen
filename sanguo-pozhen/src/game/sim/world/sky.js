// Pure simulation sun azimuth (updated by loadMap / WorldRenderer without importing rendering shaders).
export let SUN_AZ = 0.314;

export function setSunAz(az) {
  SUN_AZ = typeof az === 'number' && Number.isFinite(az) ? az : 0.314;
}
