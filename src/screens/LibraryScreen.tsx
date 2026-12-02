import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExerciseSheet, targetLabel } from '../components/ExerciseSheet';
import { ExerciseTile } from '../components/ExerciseTile';
import { Mascot } from '../components/Mascot';
import { SessionRow, SessionSheet } from '../components/SessionCard';
import { Caption, Chip, FadeSlideIn } from '../components/ui';
import { EXERCISES, type Exercise, kindLabel } from '../core/exercises';
import { EXERCISE_GROUPS, GROUPS } from '../core/insights';
import { forYouIds, prefsFromProfile, rankExercises, rankSessions } from '../core/personalize';
import { type Session, matchesQuery } from '../core/sessions';
import { useNav } from '../navigation';
import { C, CATEGORY, type Category, R, S, SHADOW, T, categoryOf, themed, tintFor } from '../theme';
import { Text, TextInput } from '../components/Text';

type Filter = 'all' | Category;
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const FILTERS: ReadonlyArray<{ id: Filter; label: string; icon: IconName }> = [
  { id: 'all', label: 'All', icon: 'view-grid-outline' },
  { id: 'strength', label: CATEGORY.strength.label, icon: CATEGORY.strength.icon as IconName },
  { id: 'posture', label: CATEGORY.posture.label, icon: CATEGORY.posture.icon as IconName },
  { id: 'core', label: CATEGORY.core.label, icon: CATEGORY.core.icon as IconName },
  { id: 'cardio', label: CATEGORY.cardio.label, icon: CATEGORY.cardio.icon as IconName },
];

/** Searchable words for an exercise: name, muscles, category, kind and the body areas it trains. */
function haystack(e: Exercise): string {
  const areas = (EXERCISE_GROUPS[e.id] ?? []).map((g) => GROUPS.find((x) => x.id === g)?.label ?? '').join(' ');
  return `${e.name} ${e.muscles ?? ''} ${tintFor(e.id).label} ${kindLabel(e.kind)} ${areas}`.toLowerCase();
}

/** The full exercise library: search, filter by category, and guided sessions that match. */
export function LibraryScreen({ initialFilter = 'all' }: { initialFilter?: Filter }) {
  const nav = useNav();
  const { profile, settings } = nav;
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [pickedSession, setPickedSession] = useState<Session | null>(null);
  const prefs = useMemo(() => prefsFromProfile(profile), [profile]);
  const forYou = useMemo(() => new Set(forYouIds(prefs)), [prefs]);
  const sessions = useMemo(() => rankSessions(prefs), [prefs]);
  // Best matches for this person first; moves that load a joint they protect go last.
  const ranked = useMemo(() => {
    const top = rankExercises(prefs);
    return [...top, ...EXERCISES.filter((e) => !top.includes(e))];
  }, [prefs]);

  const q = query.trim().toLowerCase();
  const words = q ? q.split(/\s+/) : [];
  const visible = ranked.filter((e) => (filter === 'all' || categoryOf(e.id) === filter) && words.every((w) => haystack(e).includes(w)));
  const sessionHits = q ? sessions.filter((x) => matchesQuery(x, q)) : [];
  const rows: Exercise[][] = [];
  for (let i = 0; i < visible.length; i += 2) rows.push(visible.slice(i, i + 2));

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.header}>
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.iconBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={T.title}>All exercises</Text>
          <Text style={s.sub}>
            {EXERCISES.length} moves · {sessions.length} guided sessions
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={s.search}>
          <MaterialCommunityIcons name="magnify" size={20} color={C.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Try “legs”, “neck” or “plank”"
            placeholderTextColor={C.muted}
            style={s.searchInput}
            returnKeyType="search"
            accessibilityLabel="Search exercises and sessions"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <MaterialCommunityIcons name="close-circle" size={18} color={C.muted} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow} style={s.bleed}>
          {FILTERS.map((f) => (
            <Chip
              key={f.id}
              label={f.label}
              icon={f.icon}
              selected={filter === f.id}
              onPress={() => setFilter(f.id)}
              accessibilityLabel={f.id === 'all' ? 'Show all exercises' : `Show ${f.label.toLowerCase()} exercises`}
            />
          ))}
        </ScrollView>

        {sessionHits.length > 0 && (
          <View style={{ gap: S.sm }}>
            <Caption icon="play-box-multiple-outline">{`Sessions · ${sessionHits.length}`}</Caption>
            {sessionHits.map((x) => (
              <SessionRow key={x.id} session={x} onPress={() => setPickedSession(x)} />
            ))}
          </View>
        )}

        {visible.length > 0 && (
          <Caption icon="dumbbell">{q || filter !== 'all' ? `Exercises · ${visible.length}` : 'Best for you first'}</Caption>
        )}

        {visible.length === 0 && sessionHits.length === 0 ? (
          <View style={s.noResults}>
            <Mascot size={64} mood="coaching" theme={profile.avatar} />
            <Text style={s.noResultsText}>Nothing matches “{query.trim()}”. Try a body part like “legs”, “core” or “neck”.</Text>
          </View>
        ) : (
          <View style={s.grid}>
            {rows.map((pair, idx) => (
              <View key={pair.map((e) => e.id).join('-')} style={s.gridRow}>
                {pair.map((e, j) => (
                  <FadeSlideIn key={e.id} delay={Math.min((idx * 2 + j) * 35, 300)} style={{ flex: 1 }}>
                    <ExerciseTile exercise={e} target={targetLabel(e, settings)} forYou={forYou.has(e.id) && !q} onPress={() => setPicked(e)} />
                  </FadeSlideIn>
                ))}
                {pair.length === 1 && <View style={{ flex: 1 }} />}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <ExerciseSheet
        exercise={picked}
        onClose={() => setPicked(null)}
        onStart={(e) => {
          setPicked(null);
          nav.push({ name: 'workout', exerciseId: e.id });
        }}
      />
      <SessionSheet
        session={pickedSession}
        onClose={() => setPickedSession(null)}
        onStart={(x) => {
          setPickedSession(null);
          nav.push({ name: 'workout', exerciseId: x.steps[0].exerciseId, run: { routine: x, index: 0 } });
        }}
      />
    </SafeAreaView>
  );
}

const s = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
    iconBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
    sub: { color: C.muted, fontSize: 13, fontWeight: '700' },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.md },
    search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, minHeight: 50, ...SHADOW.sm },
    searchInput: { flex: 1, color: C.text, fontSize: 15, fontWeight: '700', paddingVertical: 10 },
    bleed: { marginHorizontal: -S.lg },
    filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: S.lg, paddingVertical: 2 },
    grid: { gap: 12 },
    gridRow: { flexDirection: 'row', gap: 12 },
    noResults: { alignItems: 'center', gap: S.sm, paddingVertical: S.xl },
    noResultsText: { color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  }),
);
