import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the config. This file only changes it for the e2e build
// (mobile-e2e.yml): with E2E_ALLOW_HTTP set, Android may use plain HTTP, so the app
// can reach dummy-wca on the emulator's host. Release builds never set it.
export default ({ config }: ConfigContext): ExpoConfig => {
  const base = config as ExpoConfig;
  if (!process.env.E2E_ALLOW_HTTP) return base;
  return {
    ...base,
    plugins: (base.plugins ?? []).map(plugin => {
      if (!Array.isArray(plugin) || plugin[0] !== 'expo-build-properties') return plugin;
      const [name, options = {}] = plugin;
      return [name, { ...options, android: { ...options.android, usesCleartextTraffic: true } }];
    }),
  };
};
