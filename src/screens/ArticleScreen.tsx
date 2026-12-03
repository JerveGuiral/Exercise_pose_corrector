import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArticleRow, articleTint } from '../components/ArticleCard';
import { ExerciseIcon } from '../components/ExerciseIcon';
import { ExerciseSheet } from '../components/ExerciseSheet';
import { SessionSheet } from '../components/SessionCard';
import { FadeSlideIn, GradientCard, PressableScale } from '../components/ui';
import { ARTICLES, type Block, articleById, topicOf } from '../core/articles';
import { type Exercise, exerciseById } from '../core/exercises';
import { type Session, sessionById } from '../core/sessions';
import { useNav } from '../navigation';
import { loadReadArticles, markArticleRead } from '../services/storage';
import { C, R, S, SHADOW, T, themed } from '../theme';
import { Text } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** One Learn article: a short read that ends with a "Try it" that starts a matching exercise or session. */
export function ArticleScreen({ id }: { id: string }) {
  const nav = useNav();
  const article = articleById(id) ?? ARTICLES[0];
  const tint = articleTint(article);
  const topic = topicOf(article.topic);
  const [read, setRead] = useState<string[]>([]);
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [pickedSession, setPickedSession] = useState<Session | null>(null);

  useEffect(() => {
    markArticleRead(article.id)
      .then(loadReadArticles)
      .then(setRead)
      .catch(() => {});
  }, [article.id]);

  // Two more from the same topic first, then anything unread.
  const more = useMemo(() => {
    const same = ARTICLES.filter((a) => a.topic === article.topic && a.id !== article.id);
    const other = ARTICLES.filter((a) => a.topic !== article.topic && !read.includes(a.id));
    return [...same, ...other].slice(0, 3);
  }, [article, read]);

  const tryIt = () => {
    if (article.tryIt.kind === 'exercise') setPicked(exerciseById(article.tryIt.id));
    else setPickedSession(sessionById(article.tryIt.id) ?? null);
  };
  const tryExercise = article.tryIt.kind === 'exercise' ? article.tryIt.id : (sessionById(article.tryIt.id)?.steps[0].exerciseId ?? 'posture');

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.header}>
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.iconBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
        <Text style={s.headerTitle}>Learn</Text>
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn>
          <GradientCard from={tint.grad[0]} to={tint.grad[1]} style={s.hero}>
            <View style={s.heroIcon}>
              <MaterialCommunityIcons name={article.icon as IconName} size={44} color="#FFFFFF" />
            </View>
            <Text style={s.heroTopic}>
              {topic.label.toUpperCase()} · {article.minutes} MIN READ
            </Text>
            <Text style={s.heroTitle} accessibilityRole="header">
              {article.title}
            </Text>
            <Text style={s.heroSummary}>{article.summary}</Text>
          </GradientCard>
        </FadeSlideIn>

        <FadeSlideIn delay={60}>
          <View style={s.body}>
            {article.body.map((b, i) => (
              <BlockView key={i} block={b} accent={tint.solid} />
            ))}
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={100}>
          <PressableScale onPress={tryIt} style={s.tryCard} scaleTo={0.97} accessibilityLabel={article.tryIt.label}>
            <GradientCard from={tint.grad[0]} to={tint.grad[1]} style={s.tryIcon} bubbles={false}>
              <ExerciseIcon id={tryExercise} size={28} color="#FFFFFF" />
            </GradientCard>
            <View style={{ flex: 1 }}>
              <Text style={s.tryCaption}>TRY IT NOW</Text>
              <Text style={s.tryLabel}>{article.tryIt.label}</Text>
            </View>
            <MaterialCommunityIcons name="play-circle" size={34} color={tint.solid} />
          </PressableScale>
        </FadeSlideIn>

        <Text style={s.note}>General wellness tips, not medical advice. If something hurts or you have a health condition, check with a doctor or physiotherapist.</Text>

        {more.length > 0 && (
          <View style={{ gap: S.sm }}>
            <Text style={T.headline}>Keep reading</Text>
            {more.map((a) => (
              <ArticleRow key={a.id} article={a} read={read.includes(a.id)} onPress={() => nav.replace({ name: 'article', id: a.id })} />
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

function BlockView({ block, accent }: { block: Block; accent: string }) {
  switch (block.kind) {
    case 'p':
      return <Text style={s.p}>{block.text}</Text>;
    case 'h':
      return (
        <Text style={s.h} accessibilityRole="header">
          {block.text}
        </Text>
      );
    case 'list':
      return (
        <View style={{ gap: 8 }}>
          {block.items.map((it) => (
            <View key={it} style={s.li}>
              <View style={[s.dot, { backgroundColor: accent }]} />
              <Text style={[s.p, { flex: 1 }]}>{it}</Text>
            </View>
          ))}
        </View>
      );
    case 'tip':
      return (
        <View style={s.tip}>
          <MaterialCommunityIcons name="lightbulb-on" size={20} color={C.lemonInk} />
          <Text style={s.tipText}>{block.text}</Text>
        </View>
      );
  }
}

const s = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
    headerTitle: { color: C.text, fontSize: 18, fontWeight: '900' },
    iconBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.lg },
    hero: { borderRadius: R.xl, padding: S.xl, gap: S.sm, ...SHADOW.md },
    heroIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    heroTopic: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
    heroTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '900', lineHeight: 32 },
    heroSummary: { color: 'rgba(255,255,255,0.92)', fontSize: 15, lineHeight: 22, fontWeight: '600' },
    body: { gap: S.md },
    p: { color: C.text, fontSize: 16, lineHeight: 25 },
    h: { color: C.text, fontSize: 18, fontWeight: '900', marginTop: 6 },
    li: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 9 },
    tip: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: C.lemon, borderRadius: R.lg, padding: S.md },
    tipText: { flex: 1, color: C.lemonInk, fontSize: 15, lineHeight: 22, fontWeight: '700' },
    tryCard: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.md, ...SHADOW.sm },
    tryIcon: { width: 56, height: 56, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    tryCaption: { color: C.muted, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
    tryLabel: { color: C.text, fontSize: 16, fontWeight: '900' },
    note: { color: C.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingHorizontal: S.md },
  }),
);
