import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import { SetPicker } from '../components/SetPicker';
import { setsNoLongerVisible } from '../utils/visibleSets';
import { findParallelRoundSetIndex } from '../utils/schedule';
import { RootStackParamList } from '../navigation';

type ViewerRoute = RouteProp<RootStackParamList, 'Viewer'>;
type Nav = NativeStackNavigationProp<RootStackParamList, 'Viewer'>;

// The slide-in takes a few hundred ms; if its transitionEnd event never fires, the
// password prompt still opens after this long.
const ENTER_FALLBACK_MS = 800;

// SPEC-006 decision 2: split-screen is offered when the window's shorter side is at least
// this many dp, the usual Android tablet breakpoint. It is the window, not the device, so
// iPad Split View or Slide Over that narrows the app drops back to one pane.
const TABLET_MIN_SHORT_SIDE = 600;

interface Pane {
  /** Stable across closing the other pane, so this pane's PDF is not remounted. */
  id: number;
  /** Index into the set list; null while the pane waits for a set to be picked. */
  index: number | null;
}

/**
 * The viewer screen: one pane, or two on a tablet (SPEC-006). It owns which set each pane
 * shows, closes a set once no pane shows it, and forgets every passcode on the way out.
 */
export function ViewerScreen() {
  const route = useRoute<ViewerRoute>();
  const navigation = useNavigation<Nav>();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTablet = Math.min(width, height) >= TABLET_MIN_SHORT_SIDE;

  const { wcif, sets, markSetClosed, clearPasswords } = useCompetition();

  const [panes, setPanes] = useState<Pane[]>([{ id: 0, index: route.params.initialIndex }]);
  const [focused, setFocused] = useState(0);
  /** The pane the set picker is open for. */
  const [pickerPaneId, setPickerPaneId] = useState<number | null>(null);
  // A locked set asks for its password as soon as the viewer mounts. Holding the prompt
  // until the screen has finished sliding in keeps landscape's hidden status bar from
  // coming back over the compact bar, and the prompt no longer slides up mid-transition.
  const [hasEntered, setHasEntered] = useState(false);

  const isSplit = panes.length > 1;
  const firstSet = panes[0].index === null ? undefined : sets[panes[0].index];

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

  // A set that leaves the screen is closed, which starts its lock timer — but only once
  // no pane shows it any more (SPEC-006).
  const visibleNames = panes.flatMap(p => (p.index === null || !sets[p.index] ? [] : [sets[p.index].name]));
  const visibleKey = visibleNames.join('\n');
  const prevVisibleRef = useRef(visibleNames);
  useEffect(() => {
    for (const name of setsNoLongerVisible(prevVisibleRef.current, visibleNames)) markSetClosed(name);
    prevVisibleRef.current = visibleNames;
  }, [visibleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The window got too small for two panes (e.g. iPad Split View): keep the focused one,
  // or the one with a set if the focused pane is still empty.
  useEffect(() => {
    if (isTablet || !isSplit) return;
    const keep = panes[focused]?.index !== null ? panes[focused] : (panes.find(p => p.index !== null) ?? panes[0]);
    setPanes([keep]);
    setFocused(0);
    setPickerPaneId(null);
  }, [isTablet, isSplit]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const title = isSplit
      ? 'Scramble Sets'
      : firstSet && panes[0].index !== null ? `${panes[0].index + 1} / ${sets.length}` : 'Viewer';
    navigation.setOptions({ title });
  }, [isSplit, panes, sets.length, firstSet, navigation]);

  const setPaneIndex = useCallback((id: number, index: number) => {
    setPanes(prev => prev.map(p => (p.id === id ? { ...p, index } : p)));
  }, []);

  const split = useCallback(() => {
    const current = panes[0].index;
    const parallel = wcif && current !== null ? findParallelRoundSetIndex(wcif, sets, current) : null;
    const id = panes[0].id + 1;
    setPanes([panes[0], { id, index: parallel }]);
    setFocused(1);
    // No round runs at the same time: let the user pick one.
    if (parallel === null) setPickerPaneId(id);
  }, [panes, wcif, sets]);

  const closePane = useCallback((position: number) => {
    setPanes(prev => prev.filter((_, i) => i !== position));
    setFocused(0);
  }, []);

  useEffect(() => {
    // The Split control lives in the header in portrait; landscape has no header.
    navigation.setOptions({
      headerRight: isTablet && !isSplit && !isLandscape
        ? () => <SplitButton onPress={split} />
        : undefined,
    });
  }, [isTablet, isSplit, isLandscape, split, navigation]);

  if (sets.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>No sets available</Text>
      </View>
    );
  }

  const pickerPane = panes.find(p => p.id === pickerPaneId);

  return (
    <View style={styles.container}>
      <StatusBar hidden={isLandscape} animated />
      <View style={[styles.panes, isLandscape ? styles.panesRow : styles.panesColumn]}>
        {panes.map((pane, position) => {
          const isFocused = position === focused;
          let barEnd: React.ReactNode;
          if (isSplit) {
            barEnd = (
              <TouchableOpacity
                style={styles.barButton}
                onPress={() => closePane(position)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Close this pane"
              >
                <Text style={styles.barButtonText}>✕</Text>
              </TouchableOpacity>
            );
          } else if (isTablet && isLandscape) {
            barEnd = <SplitButton onPress={split} />;
          }
          return (
            <ViewerPane
              key={pane.id}
              index={pane.index}
              onIndexChange={index => setPaneIndex(pane.id, index)}
              canPrompt={hasEntered && pickerPaneId === null && (!isSplit || isFocused)}
              isLandscape={isLandscape}
              landscapeBarStart={position === 0 ? (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.landscapeBack}>
                  <Text style={styles.landscapeBackText}>← Back</Text>
                </TouchableOpacity>
              ) : undefined}
              barEnd={barEnd}
              // The phone viewer has no picker (parked in SPEC-006); a pane left empty
              // after closing the other one still needs it.
              onPressSetName={isSplit || pane.index === null
                ? () => { setFocused(position); setPickerPaneId(pane.id); }
                : undefined}
              outline={isSplit ? (isFocused ? 'focused' : 'unfocused') : undefined}
              onTouch={() => setFocused(position)}
            />
          );
        })}
      </View>
      <SetPicker
        visible={pickerPane !== undefined}
        currentIndex={pickerPane?.index ?? null}
        onPick={index => {
          if (pickerPane) setPaneIndex(pickerPane.id, index);
          setPickerPaneId(null);
        }}
        onClose={() => setPickerPaneId(null)}
      />
    </View>
  );
}

function SplitButton({ onPress }: { onPress(): void }) {
  return (
    <TouchableOpacity
      style={styles.barButton}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel="Split screen: show a second set"
    >
      <Text style={styles.barButtonText}>Split</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a' },
  panes: { flex: 1 },
  panesRow: { flexDirection: 'row' },
  panesColumn: { flexDirection: 'column' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
  landscapeBack: { paddingHorizontal: 4 },
  landscapeBackText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  barButton: { paddingHorizontal: 6, paddingVertical: 2 },
  barButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
