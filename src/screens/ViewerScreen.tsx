import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  StatusBar,
  Animated,
  useWindowDimensions,
  GestureResponderEvent,
} from 'react-native';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Pdf from 'react-native-pdf';
import { useCompetition } from '../store/CompetitionContext';
import { PasswordModal } from '../components/PasswordModal';
import { getSetLockState } from '../utils/setLock';
import { RootStackParamList } from '../navigation';

type ViewerRoute = RouteProp<RootStackParamList, 'Viewer'>;
type Nav = NativeStackNavigationProp<RootStackParamList, 'Viewer'>;

// A finger that travels further than this between press-in and release was
// scrolling the PDF, not tapping an arrow, so it must not change the set.
const TAP_SLOP = 12;

// The PDF is fitted to the width, so scale 1 is "fit width". Anything above
// this counts as zoomed in: the horizontal swipe and the arrows step aside so
// the pan belongs to the PDF.
const ZOOMED_IN_ABOVE = 1.05;

// The slide-in takes a few hundred ms; if its transitionEnd event never fires, the
// password prompt still opens after this long.
const ENTER_FALLBACK_MS = 800;

export function ViewerScreen() {
  const route = useRoute<ViewerRoute>();
  const navigation = useNavigation<Nav>();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const {
    sets, passwords, closedAt,
    setSetPassword, markSetOpened, markSetClosed, lockSet, clearPasswords,
  } = useCompetition();

  const [currentIndex, setCurrentIndex] = useState(route.params.initialIndex);
  const [pageCount, setPageCount] = useState(0);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  // The prompt is a Modal, i.e. its own Android window, and it copies the status bar
  // visibility from the screen when it opens. A locked set asks for its password as soon as
  // the viewer mounts, before landscape's hidden status bar has settled, so the prompt
  // brought the bar back over the compact bar. Holding the prompt until the screen has
  // finished sliding in avoids that, and it no longer slides up mid-transition either.
  const [hasEntered, setHasEntered] = useState(false);
  const [passwordError, setPasswordError] = useState(false);

  // pdfKey increments to force a clean PDF remount after a password change.
  // Readiness belongs to a specific set, so changing the index cannot render
  // the next PDF before its password has been checked.
  const [pdfKey, setPdfKey] = useState(0);
  const [pdfReadyIndex, setPdfReadyIndex] = useState<number | null>(null);
  const [pdfScale, setPdfScale] = useState(1);
  const remountTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevIndexRef = useRef(currentIndex);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const isAnimating = useRef(false);

  const currentSet = sets[currentIndex];
  const currentPassword = currentSet ? (passwords[currentSet.name] ?? '') : '';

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
      if (remountTimer.current) clearTimeout(remountTimer.current);
      clearPasswordsRef.current();
    };
  }, []);

  // When navigating to a different set, reset PDF state
  useEffect(() => {
    if (remountTimer.current) clearTimeout(remountTimer.current);
    remountTimer.current = null;
    setPdfReadyIndex(null);
    setPdfKey(0);
    setPageCount(0);
    setPasswordError(false);
    setPdfScale(1);

    // Moving to another set closes the one we left — that starts its lock timer.
    const prevSet = sets[prevIndexRef.current];
    if (prevIndexRef.current !== currentIndex && prevSet) markSetClosed(prevSet.name);
    prevIndexRef.current = currentIndex;

    if (!currentSet?.pdfPath) {
      setShowPasswordModal(false);
      return;
    }

    const lockState = getSetLockState(
      Boolean(passwords[currentSet.name]),
      closedAt[currentSet.name],
    );
    if (lockState === 'expired') {
      // Closed for too long — forget the password and ask for it again.
      lockSet(currentSet.name);
      setShowPasswordModal(true);
    } else if (lockState === 'unlocked') {
      // Still unlocked — show the PDF and stop the timer while it is open.
      markSetOpened(currentSet.name);
      setShowPasswordModal(false);
      setPdfReadyIndex(currentIndex);
    } else {
      setShowPasswordModal(true);
    }
  }, [currentIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback(
    (index: number, dir: 1 | -1 = 1) => {
      if (index < 0 || index >= sets.length || isAnimating.current) return;
      if (remountTimer.current) clearTimeout(remountTimer.current);
      remountTimer.current = null;
      setPdfReadyIndex(null);

      const nextSet = sets[index];
      if (nextSet.pdfPath && getSetLockState(
        Boolean(passwords[nextSet.name]),
        closedAt[nextSet.name],
      ) !== 'unlocked') {
        // Go straight to the password prompt with no PDF sliding underneath it.
        slideAnim.setValue(0);
        setCurrentIndex(index);
        return;
      }

      isAnimating.current = true;
      Animated.timing(slideAnim, {
        toValue: -dir * width,
        duration: 200,
        useNativeDriver: true,
      }).start(() => {
        setCurrentIndex(index);
        slideAnim.setValue(dir * width);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start(() => { isAnimating.current = false; });
      });
    },
    [sets, passwords, closedAt, slideAnim, width],
  );

  const goToPrev = useCallback(() => goTo(currentIndex - 1, -1), [currentIndex, goTo]);
  const goToNext = useCallback(() => goTo(currentIndex + 1, 1), [currentIndex, goTo]);

  useEffect(() => {
    navigation.setOptions({
      title: currentSet ? `${currentIndex + 1} / ${sets.length}` : 'Viewer',
    });
  }, [currentIndex, sets.length, currentSet, navigation]);

  // Only a leftward drag moves on to the next set. Going back is deliberately
  // button-only: a stray rightward drag used to step back a set, which closed
  // the set being scrambled and started its lock timer.
  // Without react-native-reanimated installed, gesture callbacks run on the JS
  // thread, so goToNext can be called directly. onDeactivate fires only after
  // the pan activated, and `canceled` marks a pan that was interrupted rather
  // than released.
  const swipeGesture = usePanGesture({
    enabled: pdfScale <= ZOOMED_IN_ABOVE,
    activeOffsetX: -30,
    failOffsetY: [-25, 25],
    onDeactivate: ({ canceled, translationX, velocityX }) => {
      if (canceled) return;
      if (translationX < -60 && velocityX < -200) goToNext();
    },
  });

  // The arrows fire on release, and only when the finger barely moved. Without
  // this a vertical scroll that starts on an arrow still ends in a press,
  // because the touch never leaves the button before the finger lifts.
  const touchStart = useRef({ x: 0, y: 0 });
  const handleArrowPressIn = useCallback((e: GestureResponderEvent) => {
    touchStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  }, []);
  const handleArrowPressOut = useCallback(
    (e: GestureResponderEvent, go: () => void) => {
      const dx = e.nativeEvent.pageX - touchStart.current.x;
      const dy = e.nativeEvent.pageY - touchStart.current.y;
      if (Math.hypot(dx, dy) <= TAP_SLOP) go();
    },
    [],
  );

  const handlePdfError = useCallback((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    const isPasswordErr =
      msg.toLowerCase().includes('password') ||
      msg.toLowerCase().includes('encrypted') ||
      msg.toLowerCase().includes('security');
    if (isPasswordErr) {
      // Hide the PDF before re-prompting to avoid a stale/crashing native view
      setPdfReadyIndex(null);
      setPasswordError(true);
      setShowPasswordModal(true);
    }
  }, []);

  const handleSavePassword = useCallback(
    (password: string) => {
      if (!currentSet) return;
      setSetPassword(currentSet.name, password);
      setPasswordError(false);
      setShowPasswordModal(false);
      // Give the old PDF native view a frame to fully unmount before the new one mounts
      remountTimer.current = setTimeout(() => {
        remountTimer.current = null;
        setPdfKey(k => k + 1);
        setPdfReadyIndex(currentIndex);
      }, 80);
    },
    [currentSet, currentIndex, setSetPassword],
  );

  if (!currentSet) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>No sets available</Text>
      </View>
    );
  }

  const openPasswordModal = () => {
    if (remountTimer.current) clearTimeout(remountTimer.current);
    remountTimer.current = null;
    setPasswordError(false);
    setPdfReadyIndex(null);
    setShowPasswordModal(true);
  };

  return (
    <View style={styles.container}>
      <StatusBar hidden={isLandscape} animated />
      {/* Landscape compact bar */}
      {isLandscape && (
        <View style={styles.landscapeBar}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.landscapeBack}>
            <Text style={styles.landscapeBackText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.landscapeSetName} numberOfLines={1}>{currentSet.name}</Text>
          <Text style={styles.landscapeCounter}>{currentIndex + 1}/{sets.length}</Text>
          <TouchableOpacity style={styles.lockBtn} onPress={openPasswordModal}>
            <Text style={styles.lockIcon}>{currentPassword ? '🔑' : '🔒'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Portrait info bar */}
      {!isLandscape && (
        <View style={styles.infoBar}>
          <Text style={styles.setName} numberOfLines={1} adjustsFontSizeToFit>
            {currentSet.name}
          </Text>
          {pageCount > 0 && <Text style={styles.pageCount}>{pageCount}p</Text>}
          <TouchableOpacity style={styles.lockBtn} onPress={openPasswordModal}>
            <Text style={styles.lockIcon}>{currentPassword ? '🔑' : '🔒'}</Text>
          </TouchableOpacity>
        </View>
      )}

      <GestureDetector gesture={swipeGesture}>
        <View style={styles.pdfContainer}>
          <Animated.View style={[styles.slideContent, { transform: [{ translateX: slideAnim }] }]}>
            {!currentSet.pdfPath ? (
              <View style={styles.center}>
                <Text style={styles.errorText}>No PDF loaded for this set</Text>
                <Text style={styles.errorHint}>Load a ZIP file from the home screen</Text>
              </View>
            ) : pdfReadyIndex === currentIndex ? (
              <Pdf
                key={`${currentIndex}:${pdfKey}`}
                source={{ uri: currentSet.pdfPath }}
                password={currentPassword}
                fitPolicy={0}
                minScale={0.5}
                maxScale={4}
                style={styles.pdf}
                onLoadComplete={n => { setPageCount(n); setPasswordError(false); }}
                onError={handlePdfError}
                onScaleChanged={scale => setPdfScale(scale)}
              />
            ) : (
              <View style={styles.center}>
                <Text style={styles.placeholderText}>
                  {remountTimer.current ? 'Loading…' : 'Enter password to view this set'}
                </Text>
                {!showPasswordModal && !remountTimer.current && (
                  <TouchableOpacity
                    style={styles.enterPasswordBtn}
                    onPress={openPasswordModal}
                    accessibilityRole="button"
                  >
                    <Text style={styles.enterPasswordBtnText}>Enter password</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Small edge arrows — hidden when zoomed in. They stay narrow on
                purpose: everything they do not cover is left to the PDF for
                scrolling and pinching. */}
            {currentIndex > 0 && pdfScale <= ZOOMED_IN_ABOVE && (
              <Pressable
                style={({ pressed }) => [
                  styles.navZone,
                  styles.navZoneLeft,
                  pressed && styles.navZonePressed,
                ]}
                pressRetentionOffset={{ top: 0, bottom: 0, left: 0, right: 0 }}
                onPressIn={handleArrowPressIn}
                onPressOut={e => handleArrowPressOut(e, goToPrev)}
              >
                <View style={styles.navArrowBox}>
                  <Text style={styles.navArrow}>‹</Text>
                </View>
              </Pressable>
            )}
            {currentIndex < sets.length - 1 && pdfScale <= ZOOMED_IN_ABOVE && (
              <Pressable
                style={({ pressed }) => [
                  styles.navZone,
                  styles.navZoneRight,
                  pressed && styles.navZonePressed,
                ]}
                pressRetentionOffset={{ top: 0, bottom: 0, left: 0, right: 0 }}
                onPressIn={handleArrowPressIn}
                onPressOut={e => handleArrowPressOut(e, goToNext)}
              >
                <View style={styles.navArrowBox}>
                  <Text style={styles.navArrow}>›</Text>
                </View>
              </Pressable>
            )}
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Portrait bottom bar */}
      {!isLandscape && (
        <View style={styles.navBar}>
          <TouchableOpacity
            style={[styles.navBtn, currentIndex === 0 && styles.navBtnDisabled]}
            onPress={goToPrev}
            disabled={currentIndex === 0}
          >
            <Text style={[styles.navBtnText, currentIndex === 0 && styles.navBtnTextDisabled]}>
              ← Prev
            </Text>
          </TouchableOpacity>
          <Text style={styles.counter}>{currentIndex + 1} / {sets.length}</Text>
          <TouchableOpacity
            style={[styles.navBtn, currentIndex === sets.length - 1 && styles.navBtnDisabled]}
            onPress={goToNext}
            disabled={currentIndex === sets.length - 1}
          >
            <Text style={[styles.navBtnText, currentIndex === sets.length - 1 && styles.navBtnTextDisabled]}>
              Next →
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <PasswordModal
        visible={showPasswordModal && hasEntered}
        setName={currentSet.name}
        current={currentPassword}
        showError={passwordError}
        onSave={handleSavePassword}
        onClose={() => setShowPasswordModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
  errorHint: { color: '#aaa', fontSize: 13, textAlign: 'center', lineHeight: 20 },
  placeholderText: { color: '#888', fontSize: 15, textAlign: 'center' },
  enterPasswordBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: '#003087',
  },
  enterPasswordBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  landscapeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 10,
  },
  landscapeBack: { paddingHorizontal: 4 },
  landscapeBackText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  landscapeSetName: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '600' },
  landscapeCounter: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },

  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#003087',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  setName: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600' },
  pageCount: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  lockBtn: { padding: 4 },
  lockIcon: { fontSize: 16 },

  pdfContainer: { flex: 1, position: 'relative' },
  slideContent: { flex: 1 },
  pdf: { flex: 1, width: '100%', backgroundColor: '#1a1a1a' },

  navZone: {
    position: 'absolute',
    top: '50%',
    marginTop: -24,
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navZoneLeft: { left: 4 },
  navZoneRight: { right: 4 },
  navZonePressed: { opacity: 0.5 },
  navArrowBox: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 20,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navArrow: { color: 'rgba(255,255,255,0.7)', fontSize: 28, lineHeight: 32 },

  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#222',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  navBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#003087',
    borderRadius: 8,
  },
  navBtnDisabled: { backgroundColor: '#333' },
  navBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  navBtnTextDisabled: { color: '#555' },
  counter: { color: '#ccc', fontSize: 14 },
});
