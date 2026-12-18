import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  BackHandler,
  type TextInputInstance,
} from 'react-native';
import { searchCompetitions, fetchWCIF } from '../api/wca';
import { useCompetition } from '../store/CompetitionContext';
import { Competition } from '../types/wcif';

interface Props {
  /** Focus the field on mount, e.g. when the user asked to change competition. */
  autoFocus?: boolean;
  /** Shown under the field while it is neither focused nor holding a query. */
  idleContent?: React.ReactNode;
  /** Shows a Cancel button; Android back calls it too while the field is in use. */
  onCancel?(): void;
  /** Called after the picked competition's WCIF is loaded and stored. */
  onPicked?(): void;
}

/** A search field with the WCA competition results listed right under it. */
export function CompetitionSearch({ autoFocus = false, idleContent, onCancel, onPicked }: Props) {
  const { setCompetition } = useCompetition();
  const inputRef = useRef<TextInputInstance>(null);

  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(autoFocus);
  const [results, setResults] = useState<Competition[]>([]);
  const [searching, setSearching] = useState(false);
  const [selecting, setSelecting] = useState<string | null>(null);

  const active = focused || query.trim().length > 0;

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const comps = await searchCompetitions(query.trim());
        setResults(comps);
      } catch {
        Alert.alert('Error', 'Failed to search competitions. Check your connection.');
      } finally {
        setSearching(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [query]);

  const leave = useCallback(() => {
    setQuery('');
    inputRef.current?.blur();
    setFocused(false);
    onCancel?.();
  }, [onCancel]);

  // While the field is in use, Android back leaves the search instead of the app.
  useEffect(() => {
    if (!active && !onCancel) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => sub.remove();
  }, [active, onCancel, leave]);

  const handleSelect = useCallback(
    async (comp: Competition) => {
      setSelecting(comp.id);
      try {
        const wcif = await fetchWCIF(comp.id);
        await setCompetition(comp.id, comp.name, wcif);
        setQuery('');
        inputRef.current?.blur();
        setFocused(false);
        onPicked?.();
      } catch {
        Alert.alert('Error', 'Failed to fetch competition data. Try again.');
      } finally {
        setSelecting(null);
      }
    },
    [setCompetition, onPicked],
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search competitions…"
            placeholderTextColor="#777"
            autoFocus={autoFocus}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
            accessibilityRole="search"
          />
          {searching && <ActivityIndicator style={styles.spinner} color="#003087" />}
        </View>
        {(onCancel || active) && (
          <TouchableOpacity onPress={leave} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.cancel}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>

      {!active ? (
        idleContent
      ) : (
        <>
          {results.length === 0 && !searching && query.trim().length > 0 && (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>No competitions found</Text>
            </View>
          )}
          {query.trim().length === 0 && (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Type a competition name or city</Text>
            </View>
          )}
          <FlatList
            data={results}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.list}
            // The field is focused while results are on screen, so the keyboard is up.
            // Without this the first tap on a result is swallowed by dismissing the
            // keyboard and the card needs tapping twice.
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.card}
                onPress={() => handleSelect(item)}
                disabled={selecting !== null}
              >
                {selecting === item.id ? (
                  <ActivityIndicator color="#003087" />
                ) : (
                  <>
                    <Text style={styles.compName}>{item.name}</Text>
                    <Text style={styles.compMeta}>
                      {item.city}, {item.country_iso2}
                    </Text>
                    <Text style={styles.compDate}>
                      {formatDate(item.start_date, item.end_date)}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        </>
      )}
    </View>
  );
}

function formatDate(start: string, end: string): string {
  const s = new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const e = new Date(end).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${s} – ${e}`;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f1f3f8',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchIcon: { fontSize: 15 },
  input: { flex: 1, fontSize: 15, paddingVertical: 11, color: '#1a1a1a' },
  spinner: { marginLeft: 8 },
  cancel: { fontSize: 14, color: '#003087', fontWeight: '600' },
  list: { padding: 12, paddingBottom: 20 },
  empty: { alignItems: 'center', marginTop: 32 },
  emptyText: { color: '#999', fontSize: 15 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  compName: { fontSize: 15, fontWeight: '600', color: '#1a1a1a', marginBottom: 4 },
  compMeta: { fontSize: 13, color: '#555', marginBottom: 2 },
  compDate: { fontSize: 13, color: '#888' },
  separator: { height: 8 },
});
