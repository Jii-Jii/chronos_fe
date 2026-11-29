import {
  themedStyles,
  useTheme,
  useTranslation,
} from '../providers/AppPreferences';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthIcon, type IconName } from '../components/auth/AuthIcon';
import { AccountSidebar } from '../components/main/AccountSidebar';
import {
  AppScreen,
  HeaderProfileContext,
  type HeaderAction,
} from '../components/main/AppScreen';
import {
  ConfirmBookingScreen,
  DiningScreen,
  ReserveTableScreen,
  RestaurantDetailScreen,
  RestaurantReviewsScreen,
  TableReservedScreen,
} from '../screens/dining/DiningScreens';
import { EventDetailsScreen } from '../screens/schedule/EventDetailsScreen';
import { EventFormScreen } from '../screens/schedule/EventFormScreen';
import { ScheduleScreen } from '../screens/schedule/ScheduleScreen';
import { EditProfileScreen } from '../screens/settings/EditProfileScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { authService } from '../services/authService';
import {
  availableTimes,
  saveDemoBooking,
  validBookingContact,
  validReservation,
  type BookingDraft,
  type Restaurant,
} from '../services/dining';
import { photoUri } from '../services/profilePhotos';
import { dateKey } from '../services/scheduleDates';
import { loadEvents, saveEvents } from '../services/scheduleStorage';
import type { AuthProfile } from '../types/auth';
import type { EventDraft, ScheduleEvent } from '../types/schedule';

type Tab = 'schedule' | 'restaurant' | 'assistant';
type DiningRoute =
  | { name: 'dining' }
  | { name: 'detail'; restaurant: Restaurant }
  | { name: 'reviews'; restaurant: Restaurant }
  | {
      name: 'reserve' | 'confirm' | 'reserved';
      restaurant: Restaurant;
      draft: BookingDraft;
      from: 'dining' | 'detail';
    };
type ScheduleView = 'agenda' | 'calendar';
type ScheduleRoute =
  | { name: ScheduleView }
  | { name: 'add'; from: ScheduleView }
  | { name: 'details' | 'edit'; eventId: string; from: ScheduleView };

const tabs: { tab: Tab; label: string; menuLabel: string; icon: IconName }[] = [
  {
    tab: 'schedule',
    label: 'Schedule',
    menuLabel: 'Schedule',
    icon: 'calendarClock',
  },
  {
    tab: 'restaurant',
    label: 'Restaurant Booking',
    menuLabel: 'Restaurants',
    icon: 'utensils',
  },
  {
    tab: 'assistant',
    label: 'AI Assistant',
    menuLabel: 'Chat with Chronos',
    icon: 'chat',
  },
];

function MainTabs({
  selected,
  onSelect,
}: {
  selected?: Tab;
  onSelect: (tab: Tab) => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['bottom']} style={styles.tabSurface}>
      <View accessibilityRole="tablist" style={styles.tabRow}>
        {tabs.map(({ tab, label, icon }) => {
          const active = tab === selected;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(tab)}
              style={styles.tab}
            >
              <AuthIcon
                name={icon}
                size={23}
                tint={active ? colors.ink : colors.muted}
              />
              <Text style={[styles.tabLabel, active && styles.activeLabel]}>
                {t(label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export function MainNavigator({
  profile: initialProfile,
  onSignOut,
}: {
  profile: AuthProfile | null;
  onSignOut: () => void;
}) {
  const styles = useStyles();
  const { colors, typography } = useTheme();
  const { t } = useTranslation();
  const [profile, setProfile] = useState(initialProfile);
  const [destination, setDestination] = useState<Tab>('schedule');
  const [settings, setSettings] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [route, setRoute] = useState<ScheduleRoute>({ name: 'agenda' });
  const [selected, setSelected] = useState(() => dateKey(new Date()));
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [dining, setDining] = useState<DiningRoute>({ name: 'dining' });
  const [bookingError, setBookingError] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const writeInProgress = useRef(false);

  useEffect(() => {
    let active = true;
    loadEvents().then(
      saved => {
        if (active) setEvents(saved);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const back = useCallback(() => {
    if (menuOpen) {
      setMenuOpen(false);
      return true;
    }
    if (writeInProgress.current) return true;
    if (editingProfile || settings) {
      Keyboard.dismiss();
      if (editingProfile) setEditingProfile(false);
      else setSettings(false);
      return true;
    }
    if (destination === 'restaurant' && dining.name !== 'dining') {
      Keyboard.dismiss();
      setBookingError('');
      if (dining.name === 'confirm') setDining({ ...dining, name: 'reserve' });
      else if (dining.name === 'reviews' || (dining.name === 'reserve' && dining.from === 'detail')) {
        setDining({ name: 'detail', restaurant: dining.restaurant });
      } else setDining({ name: 'dining' });
      return true;
    }
    if (route.name === 'calendar') {
      setRoute({ name: 'agenda' });
      return true;
    }
    if ('from' in route) {
      Keyboard.dismiss();
      setSaveError('');
      setRoute(
        route.name === 'edit'
          ? { ...route, name: 'details' }
          : { name: route.from },
      );
      return true;
    }
    if (destination === 'schedule') return false;
    setDestination('schedule');
    return true;
  }, [route, destination, menuOpen, settings, editingProfile, dining]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      back,
    );
    return () => subscription.remove();
  }, [back]);

  const event =
    route.name === 'details' || route.name === 'edit'
      ? events?.find(item => item.id === route.eventId)
      : undefined;

  async function persist(
    next: ScheduleEvent[],
    date: string,
    nextRoute: ScheduleRoute,
    error: string,
  ) {
    if (writeInProgress.current) return;
    writeInProgress.current = true;
    setSaving(true);
    setSaveError('');
    Keyboard.dismiss();
    try {
      await saveEvents(next);
      setEvents(next);
      setSelected(date);
      setRoute(nextRoute);
    } catch {
      setSaveError(error);
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  function saveDraft(draft: EventDraft) {
    if (!events || (route.name !== 'add' && route.name !== 'edit')) return;
    const updated = {
      ...draft,
      id:
        event?.id ??
        `event-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
    const next = event
      ? events.map(item => (item.id === event.id ? updated : item))
      : [...events, updated];
    persist(
      next,
      updated.date,
      event
        ? { name: 'details', eventId: event.id, from: route.from }
        : { name: route.from },
      'Couldn’t save this event. Try again.',
    );
  }

  function deleteEvent() {
    if (!events || !event || route.name !== 'details') return;
    persist(
      events.filter(item => item.id !== event.id),
      event.date,
      { name: route.from },
      'Couldn’t delete this event. Try again.',
    );
  }

  function navigate(next: Tab) {
    setDestination(next);
    setSettings(false);
    setMenuOpen(false);
  }

  async function saveProfile(name: string, email: string, photo?: string) {
    writeInProgress.current = true;
    try {
      const updated = await authService.updateProfile(name, email, photo);
      Keyboard.dismiss();
      setProfile(updated);
      setDining(current =>
        'draft' in current &&
        current.name !== 'reserved' &&
        current.draft.name === (profile?.name ?? '')
          ? { ...current, draft: { ...current.draft, name: updated.name } }
          : current,
      );
      setEditingProfile(false);
    } finally {
      writeInProgress.current = false;
    }
  }

  const menuAction: HeaderAction = {
    label: 'Open account menu',
    icon: 'menu',
    accent: true,
    onPress: () => setMenuOpen(true),
  };

  const backAction: HeaderAction = {
    label: 'Go back',
    icon: 'back',
    onPress: back,
  };

  function openProfile() {
    if (writeInProgress.current || editingProfile) return;
    Keyboard.dismiss();
    setMenuOpen(false);
    setEditingProfile(true);
  }

  function startBooking(
    restaurant: Restaurant,
    from: 'dining' | 'detail',
    date = dateKey(new Date()),
    time = '',
  ) {
    setBookingError('');
    setDining({
      name: 'reserve',
      restaurant,
      from,
      draft: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        date,
        guests: 2,
        time: availableTimes(restaurant, date, 2).includes(time) ? time : '',
        seating: restaurant.seating[0],
        name: profile?.name ?? '',
        phone: '',
        request: '',
        addToSchedule: false,
      },
    });
  }

  function changeBooking(changes: Partial<BookingDraft>) {
    if (writeInProgress.current) return;
    setBookingError('');
    setDining(current => {
      if (current.name !== 'reserve' && current.name !== 'confirm')
        return current;
      const draft = { ...current.draft, ...changes };
      if (
        !availableTimes(current.restaurant, draft.date, draft.guests).includes(
          draft.time,
        )
      )
        draft.time = '';
      return { ...current, draft };
    });
  }

  async function confirmBooking() {
    if (
      writeInProgress.current ||
      dining.name !== 'confirm' ||
      !validBookingContact(dining.draft)
    )
      return;
    const { restaurant, draft } = dining;
    if (!validReservation(restaurant, draft)) {
      setBookingError(
        'That time is unavailable. Go back and choose another time.',
      );
      return;
    }

    writeInProgress.current = true;
    setSaving(true);
    setBookingError('');
    Keyboard.dismiss();
    try {
      const currentEvents =
        draft.addToSchedule && loadFailed ? await loadEvents() : events;
      if (draft.addToSchedule && !currentEvents) {
        setBookingError('Schedule is still loading. Try again.');
        return;
      }
      const nextEvents = await saveDemoBooking(
        restaurant,
        draft,
        currentEvents,
      );
      if (draft.addToSchedule) {
        setEvents(nextEvents);
        setLoadFailed(false);
      }
      setDining({ ...dining, name: 'reserved' });
    } catch {
      setBookingError('Couldn’t save this demo booking. Try again.');
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  function diningScreen() {
    if (dining.name === 'dining') {
      return (
        <DiningScreen
          menuAction={menuAction}
          onOpen={restaurant => setDining({ name: 'detail', restaurant })}
          onReserve={(restaurant, date, time) =>
            startBooking(restaurant, 'dining', date, time)
          }
        />
      );
    }
    const { restaurant } = dining;
    if (dining.name === 'detail') {
      return (
        <RestaurantDetailScreen
          restaurant={restaurant}
          back={backAction}
          favorite={favorites.includes(restaurant.id)}
          onFavorite={() =>
            setFavorites(current =>
              current.includes(restaurant.id)
                ? current.filter(id => id !== restaurant.id)
                : [...current, restaurant.id],
            )
          }
          onReserve={() => startBooking(restaurant, 'detail')}
          onReviews={() => setDining({ name: 'reviews', restaurant })}
        />
      );
    }
    if (dining.name === 'reviews') {
      return <RestaurantReviewsScreen restaurant={restaurant} back={backAction} />;
    }
    const { draft } = dining;
    if (dining.name === 'reserve') {
      return (
        <ReserveTableScreen
          restaurant={restaurant}
          draft={draft}
          back={backAction}
          onChange={changeBooking}
          onContinue={() => {
            if (validReservation(restaurant, draft))
              setDining({ ...dining, name: 'confirm' });
          }}
        />
      );
    }
    if (dining.name === 'confirm') {
      return (
        <ConfirmBookingScreen
          restaurant={restaurant}
          draft={draft}
          back={backAction}
          onChange={changeBooking}
          saving={saving}
          error={bookingError}
          onConfirm={confirmBooking}
        />
      );
    }
    return (
      <TableReservedScreen
        restaurant={restaurant}
        draft={draft}
        back={backAction}
        onDining={() => setDining({ name: 'dining' })}
        onSchedule={() => {
          setSelected(draft.date);
          setRoute({ name: 'agenda' });
          setDining({ name: 'dining' });
          navigate('schedule');
        }}
      />
    );
  }

  function screen() {
    if (settings) {
      return (
        <SettingsScreen
          profile={profile}
          menuAction={menuAction}
          onBack={back}
          onEditProfile={openProfile}
        />
      );
    }
    if (destination === 'restaurant') return diningScreen();
    if (destination === 'assistant') {
      return (
        <AppScreen title={t('Chronos AI')} left={menuAction}>
          <View style={styles.placeholder}>
            <View style={styles.tile}>
              <AuthIcon name="chat" tint={colors.onPeach} size={26} />
            </View>
            <Text style={styles.placeholderTitle}>{t('AI Assistant')}</Text>
            <Text style={typography.body}>
              {t('Chat with Chronos is coming soon.')}
            </Text>
          </View>
        </AppScreen>
      );
    }
    if (route.name === 'add' || route.name === 'edit') {
      return (
        <EventFormScreen
          date={selected}
          event={event}
          saving={saving}
          saveError={saveError}
          onBack={back}
          onSave={saveDraft}
        />
      );
    }
    if (route.name === 'details' && event) {
      return (
        <EventDetailsScreen
          event={event}
          deleting={saving}
          deleteError={saveError}
          onBack={back}
          onDelete={deleteEvent}
          onEdit={() => {
            setSaveError('');
            setRoute({ ...route, name: 'edit' });
          }}
        />
      );
    }
    const view = route.name === 'calendar' ? 'calendar' : 'agenda';
    return (
      <ScheduleScreen
        key={view}
        monthly={view === 'calendar'}
        selected={selected}
        events={events}
        loadFailed={loadFailed}
        onSelect={setSelected}
        leftAction={
          view === 'calendar'
            ? { label: 'Go back', icon: 'back', onPress: back }
            : menuAction
        }
        onFullCalendar={() => setRoute({ name: 'calendar' })}
        onRetry={() => {
          setLoadFailed(false);
          setLoadAttempt(attempt => attempt + 1);
        }}
        onAdd={() => setRoute({ name: 'add', from: view })}
        onOpen={item =>
          setRoute({ name: 'details', eventId: item.id, from: view })
        }
      />
    );
  }

  const showTabs =
    !editingProfile &&
    (settings ||
      (destination === 'schedule' && route.name === 'agenda') ||
      (destination === 'restaurant' && dining.name === 'dining') ||
      destination === 'assistant');
  return (
    <SafeAreaView
      edges={showTabs ? ['top', 'left', 'right'] : undefined}
      style={styles.safe}
    >
      <HeaderProfileContext.Provider
        value={{
          name: profile?.name ?? '',
          uri: profile?.photo ? photoUri(profile.photo) : undefined,
          onPress: editingProfile || saving ? undefined : openProfile,
        }}
      >
        <View style={editingProfile ? styles.hidden : styles.scene}>
          {screen()}
        </View>
        {editingProfile && (
          <EditProfileScreen
            profile={profile}
            onBack={back}
            onSave={saveProfile}
          />
        )}
      </HeaderProfileContext.Provider>
      {showTabs && (
        <MainTabs
          selected={settings ? undefined : destination}
          onSelect={navigate}
        />
      )}
      {menuOpen && (
        <AccountSidebar
          profile={profile}
          items={tabs.map(({ tab, menuLabel, icon }) => ({
            label: menuLabel,
            icon,
            selected: !settings && destination === tab,
            onPress: () => navigate(tab),
          }))}
          settings={{
            label: 'Settings',
            icon: 'settings',
            selected: settings,
            onPress: () => {
              setMenuOpen(false);
              setSettings(true);
            },
          }}
          onClose={() => setMenuOpen(false)}
          onSignOut={onSignOut}
          onEditProfile={openProfile}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = themedStyles((colors, typography) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.cream },
    scene: { flex: 1 },
    hidden: { display: 'none' },
    tabSurface: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    tabRow: {
      flexDirection: 'row',
      alignSelf: 'center',
      width: '100%',
      maxWidth: 560,
      paddingHorizontal: 12,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 62,
      gap: 4,
      paddingHorizontal: 3,
      paddingVertical: 8,
    },
    tabLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '500',
      textAlign: 'center',
    },
    activeLabel: { color: colors.ink, fontWeight: '700' },
    placeholder: {
      padding: 24,
      borderRadius: 24,
      backgroundColor: colors.surface,
      gap: 8,
      alignItems: 'flex-start',
    },
    tile: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: colors.peach,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    placeholderTitle: { ...typography.title, fontSize: 24, lineHeight: 30 },
  }),
);
