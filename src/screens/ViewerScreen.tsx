import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCompetition } from '../store/CompetitionContext';
import { ViewerPane } from '../components/ViewerPane';
import { setsNoLongerVisible } from '../utils/visibleSets';
import { RootStackParamList } from '../navigation';

type ViewerRoute = RouteProp<RootStackParamList, 'Viewer'>;
type Nav = NativeStackNavigationProp<RootStackParamList, 'Viewer'>;

// The slide-in takes a few hundred ms; if its transitionEnd event never fires, the
// password prompt still opens after this long.
const ENTER_FALLBACK_MS = 800;

/**
 * The viewer screen: the header or landscape bar around the panes, and forgetting every
 * passcode on the way out. Each set on screen is a ViewerPane.
 */
export function ViewerScreen() {
  const route = useRoute<ViewerRoute>();
  const navigation = useNavigation<Nav>();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const { sets, markSetClosed, clearPasswords } = useCompetition();

  const [currentIndex, setCurrentIndex] = useState(route.params.initialIndex);
  // A locked set asks for its password as soon as the viewer mounts. Holding the prompt
  // until the screen has finished sliding in keeps landscape's hidden status bar from
  // coming back over the compact bar, and the prompt no longer slides up mid-transition.
  const [hasEntered, setHasEntered] = useState(false);

  const currentSet = sets[currentIndex];

  const clearPasswordsRef = useRef(clearPasswords);
  clearPasswordsRef.current = clearPasswords;

  useEffect(() => {
    const markEntered = () => setHasEntered(true);
    const unsubscribe = navigation.addListener('transitionEnd', markEntered);
    // Fallback in case the transition event never arrives (e.g. animations disabled).
    const fallback = setTimeout(markEntered, ENTER_FALLBACK_MS);
    return () => {
      unsubscribe();
      clearTimeout(fallback);
    };
  }, [navigation]);

  // Hide the React Navigation header in landscape (declarative — no setOptions churn)
  useEffect(() => {
    navigation.setOptions({ headerShown: !isLandscape });
  }, [isLandscape, navigation]);

  // Cleanup: clear in-memory passwords on unmount only
  useEffect(() => {
    return () => {
      clearPasswordsRef.current();
    };
  }, []);

  // A set that leaves the screen is closed, which starts its lock timer (SPEC-006: only
  // once no pane shows it any more).
  const visibleNames = currentSet ? [currentSet.name] : [];
  const visibleKey = visibleNames.join('\n');
  const prevVisibleRef = useRef(visibleNames);
  useEffect(() => {
    for (const name of setsNoLongerVisible(prevVisibleRef.current, visibleNames)) markSetClosed(name);
    prevVisibleRef.current = visibleNames;
  }, [visibleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    navigation.setOptions({
      title: currentSet ? `${currentIndex + 1} / ${sets.length}` : 'Viewer',
    });
  }, [currentIndex, sets.length, currentSet, navigation]);

  if (!currentSet) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>No sets available</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar hidden={isLandscape} animated />
      <ViewerPane
        index={currentIndex}
        onIndexChange={setCurrentIndex}
        canPrompt={hasEntered}
        isLandscape={isLandscape}
        landscapeBarStart={
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.landscapeBack}>
            <Text style={styles.landscapeBackText}>← Back</Text>
          </TouchableOpacity>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
  landscapeBack: { paddingHorizontal: 4 },
  landscapeBackText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
