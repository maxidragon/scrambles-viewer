import React, { useState, useCallback, useEffect, useRef, ReactNode } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Animated,
  useWindowDimensions,
  GestureResponderEvent,
  LayoutChangeEvent,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Pdf from 'react-native-pdf';
import { useCompetition } from '../store/CompetitionContext';
import { PasswordModal } from './PasswordModal';
import { getSetLockState } from '../utils/setLock';

// A finger that travels further than this between press-in and release was
// scrolling the PDF, not tapping an arrow, so it must not change the set.
const TAP_SLOP = 12;

// The PDF is fitted to the width, so scale 1 is "fit width". Anything above
// this counts as zoomed in: the horizontal swipe and the arrows step aside so
// the pan belongs to the PDF.
const ZOOMED_IN_ABOVE = 1.05;

interface Props {
  /** Index into the set list of the set this pane shows; null while waiting for a pick. */
  index: number | null;
  /**
   * The pane moved to another set. The screen owns the index because closing the set
   * left behind (its lock timer) depends on what else is on screen.
   */
  onIndexChange(index: number): void;
  /**
   * Whether the passcode prompt may open now. The prompt is a Modal, i.e. its own
   * Android window, and it copies the status bar visibility from the screen when it
   * opens; opening it before the screen has finished sliding in brought the status bar
   * back over the landscape bar.
   */
  canPrompt: boolean;
  isLandscape: boolean;
  /** Shown first in the landscape bar, e.g. the screen's Back button. */
  landscapeBarStart?: ReactNode;
  /** Shown last in the pane's top bar, e.g. Split or the pane's close button. */
  barEnd?: ReactNode;
  /** Makes the set name a button, e.g. to open a set picker for this pane. */
  onPressSetName?(): void;
  /** Split-screen: the pane the prompt and the single-pane fallback belong to. */
  outline?: 'focused' | 'unfocused';
  /** Any touch inside the pane. */
  onTouch?(): void;
}

/**
 * One scramble set in the viewer: its PDF or passcode prompt, the slide between sets,
 * the swipe and edge arrows, and the bars around it. Opening a set (the lock rules on
 * arrival) happens here; closing the set it leaves is up to the screen.
 */
export function ViewerPane({
  index, onIndexChange, canPrompt, isLandscape, landscapeBarStart, barEnd, onPressSetName, outline, onTouch,
}: Props) {
  const window = useWindowDimensions();
  // The slide between sets moves the content by the pane's own width.
  const [paneWidth, setPaneWidth] = useState<number | null>(null);
  const width = paneWidth ?? window.width;
  const handleLayout = useCallback((e: LayoutChangeEvent) => setPaneWidth(e.nativeEvent.layout.width), []);
  const {
    sets, passwords, closedAt,
    setSetPassword, markSetOpened, lockSet,
  } = useCompetition();

  const [pageCount, setPageCount] = useState(0);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordError, setPasswordError] = useState(false);

  // pdfKey increments to force a clean PDF remount after a password change.
  // Readiness belongs to a specific set, so changing the index cannot render
  // the next PDF before its password has been checked.
  const [pdfKey, setPdfKey] = useState(0);
  const [pdfReadyIndex, setPdfReadyIndex] = useState<number | null>(null);
  const [pdfScale, setPdfScale] = useState(1);
  const remountTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const isAnimating = useRef(false);

  const currentSet = index === null ? undefined : sets[index];
  const currentPassword = currentSet ? (passwords[currentSet.name] ?? '') : '';

  useEffect(() => {
    return () => {
      if (remountTimer.current) clearTimeout(remountTimer.current);
    };
  }, []);

  // Arriving at a set: reset the PDF state and apply the lock rules.
  useEffect(() => {
    if (remountTimer.current) clearTimeout(remountTimer.current);
    remountTimer.current = null;
    setPdfReadyIndex(null);
    setPdfKey(0);
    setPageCount(0);
    setPasswordError(false);
    setPdfScale(1);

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
      setPdfReadyIndex(index);
    } else {
      setShowPasswordModal(true);
    }
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  // The other pane showing the same set took its passcode: show the PDF here too. A
  // passcode this pane saved itself is already on its way through the remount timer.
  // Moving to another set changes the passcode too; that is the arrival's job above.
  const passwordSeenRef = useRef({ index, password: currentPassword });
  useEffect(() => {
    const seen = passwordSeenRef.current;
    passwordSeenRef.current = { index, password: currentPassword };
    if (seen.index !== index || seen.password === currentPassword) return;
    if (!currentPassword || !currentSet?.pdfPath || index === null) return;
    if (pdfReadyIndex === index || remountTimer.current) return;
    setShowPasswordModal(false);
    setPasswordError(false);
    setPdfKey(k => k + 1);
    setPdfReadyIndex(index);
  }, [index, currentPassword]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback(
    (target: number, dir: 1 | -1 = 1) => {
      if (target < 0 || target >= sets.length || isAnimating.current) return;
      if (remountTimer.current) clearTimeout(remountTimer.current);
      remountTimer.current = null;
      setPdfReadyIndex(null);

      const nextSet = sets[target];
      if (nextSet.pdfPath && getSetLockState(
        Boolean(passwords[nextSet.name]),
        closedAt[nextSet.name],
      ) !== 'unlocked') {
        // Go straight to the password prompt with no PDF sliding underneath it.
        slideAnim.setValue(0);
        onIndexChange(target);
        return;
      }

      isAnimating.current = true;
      Animated.timing(slideAnim, {
        toValue: -dir * width,
        duration: 200,
        useNativeDriver: true,
      }).start(() => {
        onIndexChange(target);
        slideAnim.setValue(dir * width);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start(() => { isAnimating.current = false; });
      });
    },
    [sets, passwords, closedAt, slideAnim, width, onIndexChange],
  );

  const goToPrev = useCallback(() => { if (index !== null) goTo(index - 1, -1); }, [index, goTo]);
  const goToNext = useCallback(() => { if (index !== null) goTo(index + 1, 1); }, [index, goTo]);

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
    maxPointers: 1,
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
        setPdfReadyIndex(index);
      }, 80);
    },
    [currentSet, index, setSetPassword],
  );

  const outlineStyle = outline === 'focused'
    ? styles.paneFocused
    : outline === 'unfocused' ? styles.paneUnfocused : null;

  const setNameButton = (label: string, textStyle: object) => onPressSetName ? (
    <TouchableOpacity
      style={styles.setNameButton}
      onPress={onPressSetName}
      accessibilityRole="button"
      accessibilityLabel={`${label}, change set`}
    >
      <Text style={textStyle} numberOfLines={1}>{label} ▾</Text>
    </TouchableOpacity>
  ) : (
    <Text style={[textStyle, styles.setNameFill]} numberOfLines={1} adjustsFontSizeToFit={!isLandscape}>
      {label}
    </Text>
  );

  if (index === null || !currentSet) {
    // A split-screen pane waiting for a set: only the picker can fill it.
    return (
      <View style={[styles.pane, outlineStyle]} onTouchStart={onTouch}>
        <View style={isLandscape ? styles.landscapeBar : styles.infoBar}>
          {landscapeBarStart}
          {setNameButton('Pick a set', isLandscape ? styles.landscapeSetName : styles.setName)}
          {barEnd}
        </View>
        <View style={styles.center}>
          <Text style={styles.placeholderText}>No set in this pane</Text>
          {onPressSetName && (
            <TouchableOpacity style={styles.enterPasswordBtn} onPress={onPressSetName} accessibilityRole="button">
              <Text style={styles.enterPasswordBtnText}>Pick a set</Text>
            </TouchableOpacity>
          )}
        </View>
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
    <View style={[styles.pane, outlineStyle]} onTouchStart={onTouch}>
      {/* Landscape compact bar */}
      {isLandscape && (
        <View style={styles.landscapeBar}>
          {landscapeBarStart}
          {setNameButton(currentSet.name, styles.landscapeSetName)}
          <Text style={styles.landscapeCounter}>{index + 1}/{sets.length}</Text>
          <TouchableOpacity style={styles.lockBtn} onPress={openPasswordModal}>
            <Text style={styles.lockIcon}>{currentPassword ? '🔑' : '🔒'}</Text>
          </TouchableOpacity>
          {barEnd}
        </View>
      )}

      {/* Portrait info bar */}
      {!isLandscape && (
        <View style={styles.infoBar}>
          {setNameButton(currentSet.name, styles.setName)}
          {pageCount > 0 && <Text style={styles.pageCount}>{pageCount}p</Text>}
          <TouchableOpacity style={styles.lockBtn} onPress={openPasswordModal}>
            <Text style={styles.lockIcon}>{currentPassword ? '🔑' : '🔒'}</Text>
          </TouchableOpacity>
          {barEnd}
        </View>
      )}

      {/* One finger only: a pinch-zoom must never turn into a swipe to the next set. */}
      <GestureDetector gesture={swipeGesture}>
        <View style={styles.pdfContainer} onLayout={handleLayout}>
          <Animated.View style={[styles.slideContent, { transform: [{ translateX: slideAnim }] }]}>
            {!currentSet.pdfPath ? (
              <View style={styles.center}>
                <Text style={styles.errorText}>No PDF loaded for this set</Text>
                <Text style={styles.errorHint}>Load a ZIP file from the home screen</Text>
              </View>
            ) : pdfReadyIndex === index ? (
              <Pdf
                key={`${index}:${pdfKey}`}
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
            {index > 0 && pdfScale <= ZOOMED_IN_ABOVE && (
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
            {index < sets.length - 1 && pdfScale <= ZOOMED_IN_ABOVE && (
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
            style={[styles.navBtn, index === 0 && styles.navBtnDisabled]}
            onPress={goToPrev}
            disabled={index === 0}
          >
            <Text style={[styles.navBtnText, index === 0 && styles.navBtnTextDisabled]}>
              ← Prev
            </Text>
          </TouchableOpacity>
          <Text style={styles.counter}>{index + 1} / {sets.length}</Text>
          <TouchableOpacity
            style={[styles.navBtn, index === sets.length - 1 && styles.navBtnDisabled]}
            onPress={goToNext}
            disabled={index === sets.length - 1}
          >
            <Text style={[styles.navBtnText, index === sets.length - 1 && styles.navBtnTextDisabled]}>
              Next →
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <PasswordModal
        visible={showPasswordModal && canPrompt}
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
  pane: { flex: 1 },
  paneFocused: { borderWidth: 2, borderColor: '#4c8dff' },
  paneUnfocused: { borderWidth: 2, borderColor: 'transparent' },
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
  landscapeSetName: { color: '#fff', fontSize: 13, fontWeight: '600' },
  landscapeCounter: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },

  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#003087',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  setName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  setNameFill: { flex: 1 },
  setNameButton: { flex: 1 },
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
