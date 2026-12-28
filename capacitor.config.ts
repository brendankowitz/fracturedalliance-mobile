import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.brendankowitz.asteroidalliance',
  appName: 'Asteroid Alliance',
  webDir: 'dist',
  ios: {
    // The app insets itself via env(safe-area-inset-*); letting WKWebView also
    // inset the content would double the padding.
    contentInset: 'never',
    backgroundColor: '#05060d',
  },
};

export default config;
