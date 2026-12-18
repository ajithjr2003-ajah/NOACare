/**
 * Opt-in feature flag for the NOACare India Hybrid Adaptive Clinical Engine.
 * Disabled by default in production so the existing validated engine remains
 * the default runtime path and immediate rollback option.
 */
export function isHybridEngineEnabled(env = import.meta.env, override = undefined) {
  if (typeof override === 'boolean') return override;
  return env?.VITE_NOACARE_HYBRID_ENGINE === 'true';
}

export const HYBRID_ENGINE_VERSION = '1.0.0-india-hybrid';
