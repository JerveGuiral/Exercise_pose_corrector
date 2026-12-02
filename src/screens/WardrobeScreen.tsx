import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AVATARS } from '../components/Choice';
import { Mascot } from '../components/Mascot';
import { Button, GradientCard, PopIn, PressableScale, useToast } from '../components/ui';
import type { AvatarStyle } from '../core/models';
import { giftForColor, triggerLabel, unlockedColors } from '../core/rewards';
import { CAPE_GIFT, HEADS, type Head, type Look, SHADES_GIFT, giftById, headUnlocked } from '../core/wardrobe';
import { useNav } from '../navigation';
import { useClaimedGifts } from '../services/gifts';
import { pipLook } from '../services/pip';
import { C, R, S, SHADOW, T, themed } from '../theme';
import { Text } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type Tab = 'skins' | 'outfits';

/** Dress up Pip: pick a skin (colour) and mix outfit items you've unlocked from gifts. */
export function WardrobeScreen() {
  const nav = useNav();
  const { profile, updateProfile, settings } = nav;
  const claimed = useClaimedGifts();
  const colors = unlockedColors(claimed);
  const start = useMemo(() => pipLook(), []);
  const [skin, setSkin] = useState<AvatarStyle>(profile.avatar);
  const [look, setLook] = useState<Look>(start);
  const [tab, setTab] = useState<Tab>('skins');
  const toast = useToast();
  const changed = skin !== profile.avatar || JSON.stringify(look) !== JSON.stringify(start);

  const tick = () => {
    if (settings.haptics) Haptics.selectionAsync().catch(() => {});
  };
  const pickSkin = (c: AvatarStyle) => {
    tick();
    setSkin(c);
  };
  const patch = (p: Partial<Look>) => {
    tick();
    setLook((l) => ({ ...l, ...p }));
  };
  const save = () => {
    updateProfile({ ...profile, avatar: skin, look });
    if (settings.haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast.show('Looking good! Pip’s new look is saved', 'check-circle');
    setTimeout(() => nav.back(), 650);
  };
  const lockedHint = (giftId?: string) => {
    const g = giftById(giftId);
    return g ? `Unlocks at ${triggerLabel(g.trigger)}` : 'Locked';
  };

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.header}>
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back without saving" style={s.iconBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
        <Text style={[T.title, { flex: 1 }]}>Pip’s wardrobe</Text>
      </View>

      <GradientCard from={C.pipFrom} to={C.pipTo} style={s.stage}>
        <PopIn key={`${skin}-${look.head}-${look.shades}-${look.cape}`}>
          <Mascot size={170} mood="proud" theme={skin} look={look} />
        </PopIn>
        <View style={s.counts}>
          <View style={s.count}>
            <MaterialCommunityIcons name="palette" size={14} color={C.link} />
            <Text style={s.countText}>
              {colors.length}/{AVATARS.length} skins
            </Text>
          </View>
          <View style={s.count}>
            <MaterialCommunityIcons name="tshirt-crew" size={14} color={C.link} />
            <Text style={s.countText}>
              {1 + HEADS.filter((h) => h.gift && claimed.includes(h.gift)).length + (claimed.includes(SHADES_GIFT) ? 1 : 0) + (claimed.includes(CAPE_GIFT) ? 1 : 0)}/5 items
            </Text>
          </View>
        </View>
      </GradientCard>

      <View style={s.segment} accessibilityRole="tablist">
        {(['skins', 'outfits'] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={[s.segBtn, tab === t && s.segOn]}>
            <MaterialCommunityIcons name={t === 'skins' ? 'palette-outline' : 'hanger'} size={18} color={tab === t ? C.accentInk : C.muted} />
            <Text style={[s.segText, tab === t && { color: C.accentInk }]}>{t === 'skins' ? 'Skins' : 'Outfits'}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {tab === 'skins' ? (
          <View style={s.grid}>
            {AVATARS.map((a) => {
              const open = colors.includes(a.id);
              const g = giftForColor(a.id);
              return (
                <Item
                  key={a.id}
                  label={a.label}
                  sub={open ? undefined : g ? triggerLabel(g.trigger) : 'Locked'}
                  on={skin === a.id}
                  locked={!open}
                  onPress={() => pickSkin(a.id)}
                  a11y={open ? `${a.label} skin` : `${a.label} skin, locked. ${lockedHint(g?.id)}`}
                >
                  <Mascot size={62} theme={a.id} animated={false} look={{ head: 'none', shades: false, cape: false }} />
                </Item>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: S.lg }}>
            <Slot title="Head" icon="head-outline">
              {HEADS.map((h) => {
                const open = headUnlocked(h.id, claimed);
                return (
                  <Item
                    key={h.id}
                    label={h.name}
                    sub={open ? undefined : triggerLabel(giftById(h.gift)!.trigger)}
                    on={look.head === h.id}
                    locked={!open}
                    onPress={() => patch({ head: h.id as Head })}
                    a11y={open ? h.name : `${h.name}, locked. ${lockedHint(h.gift)}`}
                  >
                    <Mascot size={62} theme={skin} animated={false} look={{ head: h.id, shades: false, cape: false }} />
                  </Item>
                );
              })}
            </Slot>
            <Slot title="Face" icon="sunglasses">
              <Item label="Nothing" on={!look.shades} onPress={() => patch({ shades: false })} a11y="No glasses">
                <Mascot size={62} theme={skin} animated={false} look={{ head: 'none', shades: false, cape: false }} />
              </Item>
              <Item
                label="Cool shades"
                sub={claimed.includes(SHADES_GIFT) ? undefined : triggerLabel(giftById(SHADES_GIFT)!.trigger)}
                on={look.shades}
                locked={!claimed.includes(SHADES_GIFT)}
                onPress={() => patch({ shades: true })}
                a11y={claimed.includes(SHADES_GIFT) ? 'Cool shades' : `Cool shades, locked. ${lockedHint(SHADES_GIFT)}`}
              >
                <Mascot size={62} theme={skin} animated={false} look={{ head: 'none', shades: true, cape: false }} />
              </Item>
            </Slot>
            <Slot title="Back" icon="human-handsdown">
              <Item label="Nothing" on={!look.cape} onPress={() => patch({ cape: false })} a11y="No cape">
                <Mascot size={62} theme={skin} animated={false} look={{ head: 'none', shades: false, cape: false }} />
              </Item>
              <Item
                label="Hero cape"
                sub={claimed.includes(CAPE_GIFT) ? undefined : triggerLabel(giftById(CAPE_GIFT)!.trigger)}
                on={look.cape}
                locked={!claimed.includes(CAPE_GIFT)}
                onPress={() => patch({ cape: true })}
                a11y={claimed.includes(CAPE_GIFT) ? 'Hero cape' : `Hero cape, locked. ${lockedHint(CAPE_GIFT)}`}
              >
                <Mascot size={62} theme={skin} animated={false} look={{ head: 'none', shades: false, cape: true }} />
              </Item>
            </Slot>
          </View>
        )}
        <View style={s.tip}>
          <MaterialCommunityIcons name="gift-outline" size={18} color={C.link} />
          <Text style={s.tipText}>Level up and keep your streak going to open gifts with new skins and outfits.</Text>
        </View>
      </ScrollView>

      <View style={s.footer}>
        <Button label={changed ? 'Save look' : 'No changes yet'} icon="check" disabled={!changed} onPress={save} />
      </View>
      <toast.Toast bottom={96} />
    </SafeAreaView>
  );
}

function Slot({ title, icon, children }: { title: string; icon: IconName; children: React.ReactNode }) {
  return (
    <View style={{ gap: S.sm }}>
      <View style={s.slotHead}>
        <MaterialCommunityIcons name={icon} size={16} color={C.muted} />
        <Text style={s.slotTitle}>{title.toUpperCase()}</Text>
      </View>
      <View style={s.grid}>{children}</View>
    </View>
  );
}

function Item({
  label,
  sub,
  on,
  locked,
  onPress,
  a11y,
  children,
}: {
  label: string;
  sub?: string;
  on: boolean;
  locked?: boolean;
  onPress: () => void;
  a11y: string;
  children: React.ReactNode;
}) {
  return (
    <PressableScale
      onPress={locked ? undefined : onPress}
      disabled={locked}
      accessibilityRole="radio"
      accessibilityState={{ selected: on, disabled: locked }}
      accessibilityLabel={a11y}
      containerStyle={s.cell}
      style={[s.item, on && s.itemOn, locked && s.itemLocked]}
    >
      <View style={locked ? { opacity: 0.35 } : undefined}>{children}</View>
      {locked && (
        <View style={s.lock}>
          <MaterialCommunityIcons name="lock" size={14} color="#FFFFFF" />
        </View>
      )}
      {on && !locked && (
        <View style={s.check}>
          <MaterialCommunityIcons name="check" size={13} color={C.accentInk} />
        </View>
      )}
      <Text style={[s.itemText, on && { color: C.link }]} numberOfLines={1}>
        {label}
      </Text>
      {sub ? (
        <Text style={s.itemSub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const s = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
    iconBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
    stage: { marginHorizontal: S.lg, borderRadius: R.xxl, alignItems: 'center', paddingVertical: S.lg, gap: S.sm },
    counts: { flexDirection: 'row', gap: S.sm },
    count: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.panel, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 5 },
    countText: { color: C.text, fontSize: 12.5, fontWeight: '800' },
    segment: { flexDirection: 'row', gap: 4, backgroundColor: C.panel2, borderRadius: R.lg, padding: 4, marginHorizontal: S.lg, marginTop: S.md },
    segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: R.md },
    segOn: { backgroundColor: C.accent },
    segText: { color: C.muted, fontSize: 14, fontWeight: '800' },
    content: { padding: S.lg, gap: S.lg, paddingBottom: S.xxl },
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', gap: S.sm },
    cell: { width: '31.6%' },
    item: { alignItems: 'center', gap: 2, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 2, borderColor: C.line, paddingVertical: S.sm, minHeight: 116, ...SHADOW.sm },
    itemOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
    itemLocked: { backgroundColor: C.panel2, borderStyle: 'dashed' },
    itemText: { color: C.text, fontSize: 13, fontWeight: '800', paddingHorizontal: 4 },
    itemSub: { color: C.muted, fontSize: 11, fontWeight: '700' },
    lock: { position: 'absolute', top: 34, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(15,23,42,0.7)', alignItems: 'center', justifyContent: 'center' },
    check: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    slotHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    slotTitle: { ...T.caption },
    tip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.md, padding: S.md },
    tipText: { flex: 1, color: C.text, fontSize: 13, lineHeight: 18, fontWeight: '600' },
    footer: { paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: S.md },
  }),
);
