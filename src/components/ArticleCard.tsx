import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { type Article, topicOf } from '../core/articles';
import { C, CATEGORY, R, S, SHADOW, themed } from '../theme';
import { Text } from './Text';
import { GradientCard, PressableScale } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** The colour family for an article's topic (follows light/dark mode). */
export const articleTint = (a: Article) => CATEGORY[topicOf(a.topic).tint];

/** Big gradient card for today's featured read. */
export function ArticleFeature({ article, read, onPress }: { article: Article; read?: boolean; onPress: () => void }) {
  const tint = articleTint(article);
  const topic = topicOf(article.topic);
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} accessibilityLabel={`Featured read: ${article.title}. ${article.minutes} minute read. ${article.summary}`}>
      <GradientCard from={tint.grad[0]} to={tint.grad[1]} style={s.feature}>
        <View style={s.featureTop}>
          <View style={s.featurePill}>
            <MaterialCommunityIcons name="star-four-points" size={12} color="#FFFFFF" />
            <Text style={s.featurePillText}>TODAY'S READ · {topic.label.toUpperCase()}</Text>
          </View>
          {read && <MaterialCommunityIcons name="check-circle" size={20} color="#FFFFFF" />}
        </View>
        <View style={s.featureBody}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={s.featureTitle}>{article.title}</Text>
            <Text style={s.featureSummary} numberOfLines={2}>
              {article.summary}
            </Text>
          </View>
          <View style={s.featureIcon}>
            <MaterialCommunityIcons name={article.icon as IconName} size={40} color="#FFFFFF" />
          </View>
        </View>
        <View style={s.featureFoot}>
          <MaterialCommunityIcons name="clock-outline" size={14} color="rgba(255,255,255,0.9)" />
          <Text style={s.featureMeta}>{article.minutes} min read</Text>
          <View style={{ flex: 1 }} />
          <Text style={s.featureCta}>Read</Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
        </View>
      </GradientCard>
    </PressableScale>
  );
}

/** Compact card for the feed and the Learn list. */
export function ArticleRow({ article, read, onPress }: { article: Article; read?: boolean; onPress: () => void }) {
  const tint = articleTint(article);
  const topic = topicOf(article.topic);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      style={s.row}
      accessibilityLabel={`${article.title}. ${topic.label}, ${article.minutes} minute read${read ? ', already read' : ''}. ${article.summary}`}
    >
      <GradientCard from={tint.grad[0]} to={tint.grad[1]} style={s.rowIcon} bubbles={false}>
        <MaterialCommunityIcons name={article.icon as IconName} size={26} color="#FFFFFF" />
      </GradientCard>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={s.rowMeta}>
          <Text style={[s.rowTopic, { color: tint.ink }]}>{topic.label.toUpperCase()}</Text>
          <Text style={s.rowMin}>· {article.minutes} min</Text>
          {read && (
            <View style={s.readTag}>
              <MaterialCommunityIcons name="check" size={11} color={C.good} />
              <Text style={s.readText}>Read</Text>
            </View>
          )}
        </View>
        <Text style={s.rowTitle} numberOfLines={2}>
          {article.title}
        </Text>
        <Text style={s.rowSummary} numberOfLines={2}>
          {article.summary}
        </Text>
      </View>
    </PressableScale>
  );
}

const s = themed(() =>
  StyleSheet.create({
    feature: { borderRadius: R.xl, padding: S.lg, gap: S.md, ...SHADOW.md },
    featureTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    featurePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    featurePillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
    featureBody: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    featureTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '900', lineHeight: 26 },
    featureSummary: { color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20, fontWeight: '600' },
    featureIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
    featureFoot: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    featureMeta: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '700' },
    featureCta: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.md, ...SHADOW.sm },
    rowIcon: { width: 58, height: 58, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    rowTopic: { fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
    rowMin: { color: C.muted, fontSize: 12, fontWeight: '700' },
    readTag: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 4, backgroundColor: C.goodSoft, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
    readText: { color: C.good, fontSize: 11, fontWeight: '800' },
    rowTitle: { color: C.text, fontSize: 16, fontWeight: '900', lineHeight: 21 },
    rowSummary: { color: C.muted, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  }),
);
