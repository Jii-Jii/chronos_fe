import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { themedStyles, useTranslation } from '../../providers/AppPreferences';
import type { Restaurant } from '../../services/dining';
import { gradient } from '../../theme/gradient';

// The pose of a card at each place in the stack: three places behind, the front, leaving and gone
// (Figma screens 32–34, but with every card upright). `place` counts from the front: -1 is the next card,
// 1 has been swiped away.
const place = [-3, -2, -1, 0, 0.6, 1];
const drop = [-209, -154, -81, 0, 180, 300];
const size = [0.69, 0.77, 0.87, 1, 1, 1];
const fade = [0, 1, 1, 1, 1, 0];

/** The stack's height at full size; on short screens the whole stack is scaled down to fit. */
const STACK_HEIGHT = 456;
/** The front card's distance from the top of the full stack; the cards behind show above it. */
const CARD_TOP = 120;
/** How far a finger travels to move on by one card. The front card stays under the finger. */
const SWIPE = 300;
const nativeDriver = Platform.OS !== 'web';

// The restaurant in front when the stack was last shown, so opening one and coming back keeps your place.
let lastFront = '';

export function CardStack({ restaurants, times, favorites, onFavorite, onOpen, onReserve }: {
  restaurants: Restaurant[];
  /** The free times shown on a restaurant's card. */
  times: (restaurant: Restaurant) => string[];
  favorites: string[];
  onFavorite: (restaurant: Restaurant) => void;
  onOpen: (restaurant: Restaurant) => void;
  onReserve: (restaurant: Restaurant, time: string) => void;
}) {
  const styles = useStyles();
  const { t } = useTranslation();
  const count = restaurants.length;
  // The cards form a loop: `front` keeps counting, and `at` turns it into a restaurant.
  const at = (index: number) => ((index % count) + count) % count;
  const [front, setFront] = useState(() => Math.max(0, restaurants.findIndex(item => item.id === lastFront)));
  const [position] = useState(() => new Animated.Value(front));
  const [height, setHeight] = useState(STACK_HEIGHT);
  const current = restaurants[at(front)];
  // A new search or filter replaces the whole stack, so it eases in rather than popping into place.
  const [entry] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(entry, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }).start();
  }, [entry]);
  const [rise] = useState(() => entry.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }));
  useEffect(() => { lastFront = current.id; }, [current.id]);

  // The finger's speed when it let go, so the card carries on at that speed.
  const velocity = useRef(0);
  const slide = (to: number) => Animated.spring(position, {
    toValue: to, velocity: velocity.current, speed: 14, bounciness: 0, overshootClamping: true, useNativeDriver: nativeDriver,
  }).start();

  // Moving to another card starts only once the new set of cards is on screen; redrawing them mid-move makes
  // them jump on a phone.
  useLayoutEffect(() => { slide(front); }, [front]);

  function settle(next: number, speed = 0) {
    velocity.current = speed;
    if (next === front) slide(next);
    else setFront(next);
  }

  // A browser still sends a click when a mouse swipe ends on the card, so presses right after a swipe are ignored.
  const swipedAt = useRef(0);
  const press = (action: () => void) => () => { if (Date.now() - swipedAt.current > 300) action(); };

  // The gesture handlers are created once, so they read the latest card through this ref.
  const latest = useRef({ front, count, settle });
  latest.current = { front, count, settle };
  const [pan] = useState(() => {
    const vertical = (dx: number, dy: number) => latest.current.count > 1 && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx);
    // Down moves on to the next card; up brings the last one back.
    const step = (dy: number) => Math.max(-1, Math.min(1, dy / SWIPE));
    return PanResponder.create({
      // Capture, so a swipe that starts on a time button still moves the stack.
      onMoveShouldSetPanResponderCapture: (_, gesture) => vertical(gesture.dx, gesture.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gesture) => position.setValue(latest.current.front + step(gesture.dy)),
      onPanResponderRelease: (_, gesture) => {
        swipedAt.current = Date.now();
        const moved = step(gesture.dy);
        const far = Math.abs(moved) > 0.25 || Math.abs(gesture.vy) > 0.5;
        latest.current.settle(latest.current.front + (far ? Math.sign(moved) : 0), (gesture.vy * 1000) / SWIPE);
      },
      onPanResponderTerminate: () => {
        swipedAt.current = Date.now();
        latest.current.settle(latest.current.front);
      },
    });
  });

  // The card just swiped away, the front one and up to three behind it. Drawn back to front.
  const behind = Math.min(3, count - 1);
  const indexes = count > 1 ? Array.from({ length: behind + 2 }, (_, step) => front + behind - step) : [front];
  // With one or two restaurants there are fewer cards behind, so the stack moves up instead of leaving their
  // room empty.
  const lift = behind === 0 ? 108 : behind === 1 ? 48 : 0;
  const stackHeight = STACK_HEIGHT - lift;
  const scale = Math.min(1, height / stackHeight);

  return (
    <Animated.View style={[styles.root, { opacity: entry, transform: [{ translateY: rise }] }]}>
      <View style={[styles.area, lift > 0 && height >= stackHeight && styles.fromTop]} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
        <View {...pan.panHandlers} style={[styles.stack, { height: stackHeight, transform: [{ scale }] }]}>
          {indexes.map(index => {
            const restaurant = restaurants[at(index)];
            return (
              <Card key={index} index={index} top={CARD_TOP - lift} position={position} active={index === front} restaurant={restaurant}
                times={times(restaurant)} favorite={favorites.includes(restaurant.id)}
                onFavorite={press(() => onFavorite(restaurant))} onOpen={press(() => onOpen(restaurant))}
                onReserve={time => press(() => onReserve(restaurant, time))()} />
            );
          })}
        </View>
      </View>
      {count > 1 && (
        // Tapping the hint also moves on, for anyone who cannot swipe.
        <Pressable accessibilityRole="button" accessibilityLabel={t('Next restaurant')} onPress={() => settle(front + 1)}
          style={({ pressed }) => [styles.position, pressed && styles.pressed]}>
          {count <= 8 ? (
            <View style={styles.dots}>
              {restaurants.map((item, index) => <View key={item.id} style={[styles.dot, index === at(front) && styles.activeDot]} />)}
            </View>
          ) : <Text style={styles.hint}>{at(front) + 1} / {count}</Text>}
          <Text style={styles.hint}>{t('Swipe down for the next one')}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

function Card({ index, top, position, active, restaurant, times, favorite, onFavorite, onOpen, onReserve }: {
  /** This card's place in the loop, and where the stack is now. */
  index: number;
  /** Where the front card sits in the stack. */
  top: number;
  position: Animated.Value;
  /** Only the front card can be pressed. */
  active: boolean;
  restaurant: Restaurant;
  times: string[];
  favorite: boolean;
  onFavorite: () => void;
  onOpen: () => void;
  onReserve: (time: string) => void;
}) {
  // Made once per card: a phone runs these by itself, and swapping them during a move makes the card jump.
  const [motion] = useState(() => {
    const inputRange = place.map(offset => index + offset);
    const follow = (outputRange: number[]) => position.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
    return {
      opacity: follow(fade),
      translateY: follow(drop),
      scale: follow(size),
      badges: position.interpolate({ inputRange: [index - 0.4, index], outputRange: [0, 1], extrapolate: 'clamp' }),
    };
  });
  const styles = useStyles();
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  // 'box-none' lets the buttons be pressed even inside a parent that ignores presses, so say 'none' behind.
  const buttons = active ? 'box-none' : 'none';
  const details = [restaurant.tags[0] && t(restaurant.tags[0]), restaurant.distance ?? restaurant.area, restaurant.price];
  return (
    <Animated.View pointerEvents={active ? 'auto' : 'none'} aria-hidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[styles.slot, { top, opacity: motion.opacity, transform: [{ translateY: motion.translateY }, { scale: motion.scale }] }]}>
      <View style={styles.card}>
        {/* The whole card opens the restaurant; the buttons on it keep their own action. */}
        <Pressable accessibilityRole="button" accessibilityLabel={restaurant.name} onPress={onOpen} style={styles.fill} />
        <View pointerEvents="none" style={styles.photo}>
          {restaurant.imageUrl && !failed && (
            <Image source={{ uri: restaurant.imageUrl }} resizeMode="cover" onError={() => setFailed(true)} style={styles.image} />
          )}
        </View>
        <View pointerEvents="none" style={styles.info}>
          <Text numberOfLines={1} style={styles.name}>{restaurant.name}</Text>
          <Text numberOfLines={1} style={styles.details}>{details.filter(Boolean).join(' · ')}</Text>
        </View>
        <View pointerEvents={buttons} style={styles.times}>
          {times.map(time => (
            <Pressable key={time} accessibilityRole="button" accessibilityLabel={`${restaurant.name} ${time}`}
              onPress={() => onReserve(time)} style={({ pressed }) => [styles.time, pressed && styles.pressed]}>
              <Text style={styles.timeText}>{time}</Text>
            </Pressable>
          ))}
        </View>
        <Animated.View pointerEvents={buttons} style={[styles.badges, { opacity: motion.badges }]}>
          <Text style={[styles.pill, styles.rating]}>★ {restaurant.rating}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t(favorite ? 'Remove favorite' : 'Add favorite')}
            accessibilityState={{ selected: favorite }} onPress={onFavorite}
            style={({ pressed }) => [styles.heart, pressed && styles.pressed]}>
            <Text style={styles.heartText}>{favorite ? '♥' : '♡'}</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  root: { flex: 1 },
  // Above the hint, so a leaving card covers it. A swipe on the web would otherwise select the card's text.
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', zIndex: 1, userSelect: 'none' },
  fromTop: { justifyContent: 'flex-start' },
  stack: { width: '100%', maxWidth: 360, flexShrink: 0, ...(Platform.OS === 'web' ? ({ touchAction: 'none' } as object) : null) },
  slot: { position: 'absolute', left: 0, right: 0, height: 328 },
  card: { flex: 1, borderRadius: 28, borderWidth: 4, borderColor: colors.surface, backgroundColor: colors.surface, overflow: 'hidden', boxShadow: '0px -2px 20px rgba(71, 36, 23, 0.18)' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  // Without a photo the gradient shows.
  photo: { height: 192, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', backgroundColor: colors.tan, ...gradient(180, colors.tan, colors.primaryLight) },
  image: { width: '100%', height: '100%' },
  info: { paddingHorizontal: 18, paddingTop: 14, gap: 2 },
  name: { ...typography.title, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  details: { color: colors.muted, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  times: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingTop: 12 },
  time: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.cream },
  timeText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  pill: { color: colors.ink, backgroundColor: colors.surface, overflow: 'hidden', fontSize: 13, lineHeight: 19, fontWeight: '700' },
  badges: { position: 'absolute', top: 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  rating: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 15 },
  heart: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  heartText: { color: colors.ink, fontSize: 20, lineHeight: 24 },
  position: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 36, alignSelf: 'center', paddingHorizontal: 12 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.tan },
  activeDot: { width: 18, backgroundColor: colors.primary },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  pressed: { opacity: 0.7 },
}));
