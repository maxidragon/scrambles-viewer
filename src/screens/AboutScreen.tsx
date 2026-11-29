import React, { useCallback } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Share,
  Linking,
  Platform,
  ScrollView,
} from 'react-native';
import Constants from 'expo-constants';

const PACKAGE_NAME = 'com.maxidragon.scrambles.viewer';
const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PACKAGE_NAME}`;
// Opens the listing in the Play Store app instead of the browser.
const PLAY_STORE_APP_URL = `market://details?id=${PACKAGE_NAME}`;

// Both actions point at the Google Play listing, so they only make sense on Android.
// The app links nowhere else on purpose: see docs/PLAY_STORE.md, "Donations are not in
// the app".
const SHOW_STORE_ACTIONS = Platform.OS === 'android';

export function AboutScreen() {
  const version = Constants.expoConfig?.version ?? '';

  const shareApp = useCallback(() => {
    Share.share({
      message: `Scrambles Viewer shows a competition's scramble PDFs in schedule order. ${PLAY_STORE_URL}`,
    }).catch(() => undefined);
  }, []);

  const rateApp = useCallback(() => {
    Linking.openURL(PLAY_STORE_APP_URL).catch(() =>
      Linking.openURL(PLAY_STORE_URL).catch(() => undefined),
    );
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Image source={require('../../assets/icon.png')} style={styles.icon} />
        <Text style={styles.name}>Scrambles Viewer</Text>
        {version ? <Text style={styles.version}>Version {version}</Text> : null}
        <Text style={styles.description}>
          Shows a competition's scramble PDFs in schedule order, for scramblers at WCA
          competitions.
        </Text>
      </View>

      {SHOW_STORE_ACTIONS && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Like the app?</Text>
          <Text style={styles.cardText}>
            Tell other scramblers about it, or leave a rating on Google Play. Feedback there
            decides what gets improved next.
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={shareApp}>
              <Text style={styles.btnTextSecondary}>Share app</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} onPress={rateApp}>
              <Text style={styles.btnText}>Rate on Google Play</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Text style={styles.disclaimer}>
        Unofficial app, not affiliated with or endorsed by the World Cube Association.
        Competition data comes from the public WCA API. Your ZIP, PDFs and passwords never
        leave this device.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  icon: { width: 72, height: 72, borderRadius: 16, marginBottom: 6 },
  name: { fontSize: 20, fontWeight: '700', color: '#1a1a1a' },
  version: { fontSize: 13, color: '#777' },
  description: { fontSize: 14, color: '#555', textAlign: 'center', lineHeight: 20, marginTop: 6 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1a237e' },
  cardText: { fontSize: 14, color: '#555', textAlign: 'center', lineHeight: 20 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  btn: {
    backgroundColor: '#003087',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  btnSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#003087',
  },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  btnTextSecondary: { color: '#003087', fontSize: 14, fontWeight: '600' },
  disclaimer: { fontSize: 12, color: '#888', textAlign: 'center', lineHeight: 18 },
});
