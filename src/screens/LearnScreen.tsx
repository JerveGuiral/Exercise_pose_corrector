import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArticleRow } from '../components/ArticleCard';
import { Chip, FadeSlideIn } from '../components/ui';
import { ARTICLES, TOPICS, type Topic, articlesFor } from '../core/articles';
import { prefsFromProfile } from '../core/personalize';
import { useNav } from '../navigation';
import { loadReadArticles } from '../services/storage';
import { C, R, S, SHADOW, T, themed } from '../theme';
import { Text } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Every Learn article, filterable by topic. Unread and goal-matching ones come first. */
export function LearnScreen() {
  const nav = useNav();
  const prefs = useMemo(() => prefsFromProfile(nav.profile), [nav.profile]);
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const [read, setRead] = useState<string[]>([]);

  useEffect(() => {
    loadReadArticles().then(setRead).catch(() => {});
  }, []);

  const list = articlesFor(prefs.goals, read).filter((a) => topic === 'all' || a.topic === topic);
  const readCount = ARTICLES.filter((a) => read.includes(a.id)).length;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.header}>
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.iconBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={T.title}>Learn</Text>
          <Text style={s.sub}>
            {ARTICLES.length} short reads · {readCount} read
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow} style={s.bleed}>
          <Chip label="All" icon="view-grid-outline" selected={topic === 'all'} onPress={() => setTopic('all')} accessibilityLabel="Show all articles" />
          {TOPICS.map((t) => (
            <Chip
              key={t.id}
              label={t.label}
              icon={t.icon as IconName}
              selected={topic === t.id}
              onPress={() => setTopic(t.id)}
              accessibilityLabel={`Show ${t.label} articles`}
            />
          ))}
        </ScrollView>
        {list.map((a, i) => (
          <FadeSlideIn key={a.id} delay={Math.min(i * 35, 280)}>
            <ArticleRow article={a} read={read.includes(a.id)} onPress={() => nav.push({ name: 'article', id: a.id })} />
          </FadeSlideIn>
        ))}
      </ScrollView>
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
    bleed: { marginHorizontal: -S.lg },
    filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: S.lg, paddingVertical: 2 },
  }),
);
