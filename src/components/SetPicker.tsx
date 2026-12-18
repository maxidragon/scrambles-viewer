import React, { useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, SectionList, StyleSheet } from 'react-native';
import { useCompetition } from '../store/CompetitionContext';
import { getVenueTimezone } from '../utils/schedule';
import { groupSetsByRound } from '../utils/rounds';

interface Props {
  visible: boolean;
  /** The set the pane shows now, highlighted in the list; null for an empty pane. */
  currentIndex: number | null;
  onPick(index: number): void;
  onClose(): void;
}

/**
 * Picks the set for one split-screen pane (SPEC-006), grouped by day and round like the
 * home list, with the same lock glyph per set.
 */
export function SetPicker({ visible, currentIndex, onPick, onClose }: Props) {
  const { wcif, sets, passwords } = useCompetition();
  const timezone = wcif ? getVenueTimezone(wcif) : 'UTC';

  const sections = useMemo(
    () => groupSetsByRound(sets, timezone).map(group => ({
      title: group.title,
      time: group.time,
      day: group.day,
      data: group.setIndexes,
    })),
    [sets, timezone],
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Pick a set</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close set picker"
            >
              <Text style={styles.close}>Cancel</Text>
            </TouchableOpacity>
          </View>
          <SectionList
            sections={sections}
            keyExtractor={index => sets[index].name}
            initialNumToRender={30}
            renderSectionHeader={({ section }) => (
              <View>
                {section.day && (
                  <View style={styles.dayHeader}>
                    <Text style={styles.dayTitle}>{section.day}</Text>
                  </View>
                )}
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                  <Text style={styles.sectionTime}>{section.time}</Text>
                </View>
              </View>
            )}
            renderItem={({ item: index }) => {
              const set = sets[index];
              const isCurrent = index === currentIndex;
              return (
                <TouchableOpacity
                  style={[styles.setRow, isCurrent && styles.setRowCurrent]}
                  onPress={() => onPick(index)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCurrent }}
                >
                  <View style={[styles.dot, set.pdfPath ? styles.dotLoaded : styles.dotEmpty]} />
                  <Text style={styles.setName}>{set.name}</Text>
                  {set.pdfPath ? (
                    <Text style={styles.lockIndicator}>{passwords[set.name] ? '🔑' : '🔒'}</Text>
                  ) : (
                    <Text style={styles.noFile}>No PDF</Text>
                  )}
                </TouchableOpacity>
              );
            }}
            stickySectionHeadersEnabled
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#1a1a1a' },
  close: { fontSize: 15, color: '#003087', fontWeight: '600' },
  dayHeader: { backgroundColor: '#003087', paddingHorizontal: 14, paddingVertical: 6 },
  dayTitle: { fontSize: 13, fontWeight: '700', color: '#fff', letterSpacing: 0.3 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#e8eaf6',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#c5cae9',
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1a237e' },
  sectionTime: { fontSize: 12, color: '#5c6bc0' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  setRowCurrent: { backgroundColor: '#e3ecff' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 12 },
  dotLoaded: { backgroundColor: '#4caf50' },
  dotEmpty: { backgroundColor: '#ccc' },
  setName: { flex: 1, fontSize: 14, color: '#1a1a1a' },
  lockIndicator: { fontSize: 13 },
  noFile: { fontSize: 12, color: '#bbb' },
});
