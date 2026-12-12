import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { CompetitionProvider } from './src/store/CompetitionContext';
import { Navigation } from './src/navigation';
import { setWcaOrigin } from './src/api/wca';

// Set at build time for the e2e tests (mobile-e2e.yml), which run against dummy-wca.
// Release builds leave it unset and talk to the real WCA.
if (process.env.EXPO_PUBLIC_WCA_URL) {
  setWcaOrigin(process.env.EXPO_PUBLIC_WCA_URL);
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <CompetitionProvider>
        <Navigation />
      </CompetitionProvider>
    </GestureHandlerRootView>
  );
}
