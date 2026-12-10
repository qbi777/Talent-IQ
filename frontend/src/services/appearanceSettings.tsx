// Compatibility shim: the appearance context/provider now lives in app/providers.
// Existing imports from '../services/appearanceSettings' continue to resolve unchanged.
export * from '../app/providers/AppearanceProvider';
