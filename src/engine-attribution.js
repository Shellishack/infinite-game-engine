import enginePackage from '../package.json' with { type: 'json' };
import branding from './engine-branding.json' with { type: 'json' };

export const engineAttribution = Object.freeze({
  ...branding,
  package: enginePackage.name,
  version: enginePackage.version,
});
