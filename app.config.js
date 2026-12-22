// Adds to app.json what can't be written there: the Google Maps key the
// Android app needs. It is never committed. For store builds it's an EAS
// environment variable; for local builds, a line in .env.local:
//   GOOGLE_MAPS_API_KEY=...
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  // Without a key the Android app would ship with a broken map: stop the build instead.
  if (!key && process.env.EAS_BUILD_PLATFORM === 'android')
    throw new Error('GOOGLE_MAPS_API_KEY is not set for this build. Add it with: eas env:create');
  if (!key) return config;
  return { ...config, plugins: [...config.plugins, ['react-native-maps', { androidGoogleMapsApiKey: key }]] };
};
