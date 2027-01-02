'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  emptyDashboardData,
  parseDashboardData,
} from '../lib/dashboard-data';
import type {
  DashboardData,
  Event,
  Expense,
  Task,
} from '../lib/dashboard-data';
import { createClient } from '../lib/supabase';

type Page =
  | 'Dashboard'
  | 'Tasks'
  | 'Calendar'
  | 'Expenses'
  | 'Assistant'
  | 'Documents'
  | 'Reports'
  | 'Notifications'
  | 'Settings';
type SyncState = 'checking' | 'synced' | 'local' | 'error';
type CalendarView = 'Month' | 'Week' | 'Day';
type DocumentEntry = {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
};
type RecordKind = 'tasks' | 'events' | 'expenses';

const pages: Page[] = [
  'Dashboard',
  'Tasks',
  'Calendar',
  'Expenses',
  'Assistant',
  'Documents',
  'Reports',
  'Notifications',
  'Settings',
];
const maxDocumentSize = 10 * 1024 * 1024;
const allowedDocumentTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readLocalData(key: string) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? parseDashboardData(raw) : null;
  } catch (error) {
    console.error(`Unable to read SARVAM local data (${key}):`, error);
    return null;
  }
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatFileSize(size: number) {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Home() {
  const router = useRouter();
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const [authChecked, setAuthChecked] = useState(false);
  const [userId, setUserId] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [page, setPage] = useState<Page>('Dashboard');
  const [data, setData] = useState<DashboardData>(emptyDashboardData);
  const [loaded, setLoaded] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>('checking');
  const [syncMessage, setSyncMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [legacyData, setLegacyData] = useState<DashboardData | null>(null);
  const [documents, setDocuments] = useState<DocumentEntry[]>([]);
  const [documentMessage, setDocumentMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Personal');
  const [priority, setPriority] = useState<Task['priority']>('normal');
  const [paymentMethod, setPaymentMethod] = useState('Other');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [search, setSearch] = useState('');
  const [calendarView, setCalendarView] = useState<CalendarView>('Month');
  const [selectedDate, setSelectedDate] = useState(localDateKey(new Date()));
  const [calendarMonth, setCalendarMonth] = useState(() =>
    localDateKey(new Date()).slice(0, 7)
  );
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function initializeDashboard() {
      let supabase;
      let user: {
        id: string;
        email?: string;
        user_metadata?: Record<string, unknown>;
      } | null = null;

      try {
        supabase = createClient();
        const { data: authData, error } = await supabase.auth.getUser();
        if (error || !authData.user) {
          router.replace('/login');
          return;
        }
        user = authData.user;
      } catch (error) {
        console.error('Failed to verify the SARVAM session:', error);
        router.replace('/login');
        return;
      }

      if (!active || !user) return;

      setUserId(user.id);
      setUserEmail(user.email ?? '');
      setProfilePhone(
        typeof user.user_metadata?.phone === 'string'
          ? user.user_metadata.phone
          : ''
      );
      const localTheme = window.localStorage.getItem(`sarvam-theme:${user.id}`);
      if (localTheme === 'light' || localTheme === 'dark') setTheme(localTheme);
      const localData = readLocalData(`sarvam-demo-v1:${user.id}`);
      const previousDemoData = readLocalData('sarvam-demo-v1');
      let initialData = localData ?? emptyDashboardData;

      try {
        const { data: cloudRow, error } = await supabase
          .from('sarvam_workspace_state')
          .select('payload')
          .eq('user_id', user.id)
          .maybeSingle();

        if (error) throw error;

        const { data: documentRows, error: documentsError } = await supabase
          .from('sarvam_documents')
          .select('id, file_name, storage_path, mime_type, size_bytes, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (documentsError) throw documentsError;
        const { data: preferences, error: preferencesError } = await supabase
          .from('sarvam_user_preferences')
          .select('theme, notification_preferences')
          .eq('user_id', user.id)
          .maybeSingle();
        if (preferencesError) throw preferencesError;
        const { data: profile, error: profileError } = await supabase
          .from('sarvam_profiles')
          .select('display_name, phone')
          .eq('id', user.id)
          .maybeSingle();
        if (profileError) throw profileError;
        const { data: taskRows, error: tasksError } = await supabase
          .from('sarvam_tasks')
          .select('id, title, description, due_at, priority, status, category')
          .eq('user_id', user.id)
          .order('created_at', { ascending: true });
        if (tasksError) throw tasksError;
        const { data: eventRows, error: eventsError } = await supabase
          .from('sarvam_events')
          .select('id, title, description, starts_at, category')
          .eq('user_id', user.id)
          .order('starts_at', { ascending: true });
        if (eventsError) throw eventsError;
        const { data: expenseRows, error: expensesError } = await supabase
          .from('sarvam_expenses')
          .select('id, title, description, amount, category, payment_method, incurred_on')
          .eq('user_id', user.id)
          .order('incurred_on', { ascending: false });
        if (expensesError) throw expensesError;
        if (!active) return;

        if (cloudRow) {
          const cloudData = parseDashboardData(cloudRow.payload);
          if (!cloudData) {
            throw new Error('The saved SARVAM workspace data is invalid.');
          }
          initialData = cloudData;
        } else if (!localData && previousDemoData) {
          setLegacyData(previousDemoData);
        }

        const hasDedicatedRecords =
          (taskRows?.length ?? 0) > 0 ||
          (eventRows?.length ?? 0) > 0 ||
          (expenseRows?.length ?? 0) > 0;
        if (hasDedicatedRecords) {
          initialData = {
            ...initialData,
            name:
              profile?.display_name ||
              (typeof user.user_metadata?.name === 'string'
                ? user.user_metadata.name
                : initialData.name),
            tasks: (taskRows ?? []).map((row) => ({
              id: row.id,
              title: row.title,
              done: row.status === 'completed',
              date: row.due_at ?? '',
              description: row.description ?? '',
              priority: row.priority as Task['priority'],
              category: row.category ?? 'Personal',
            })),
            events: (eventRows ?? []).map((row) => ({
              id: row.id,
              title: row.title,
              date: row.starts_at.slice(0, 10),
              description: row.description ?? '',
            })),
            expenses: (expenseRows ?? []).map((row) => ({
              id: row.id,
              title: row.title,
              amount: Number(row.amount),
              date: row.incurred_on,
              category: row.category ?? 'Other',
              paymentMethod: row.payment_method ?? 'Other',
            })),
          };
        } else if (
          profile?.display_name ||
          typeof user.user_metadata?.name === 'string'
        ) {
          initialData = {
            ...initialData,
            name:
              profile?.display_name ||
              (typeof user.user_metadata?.name === 'string'
                ? user.user_metadata.name
                : initialData.name),
          };
        }

        setDocuments(documentRows ?? []);
        setProfilePhone(profile?.phone ?? '');
        if (preferences?.theme === 'light' || preferences?.theme === 'dark') {
          setTheme(preferences.theme);
        }
        if (
          preferences?.notification_preferences &&
          typeof preferences.notification_preferences === 'object'
        ) {
          const notificationPreferences = preferences.notification_preferences as {
            enabled?: unknown;
          };
          if (typeof notificationPreferences.enabled === 'boolean') {
            setNotificationsEnabled(notificationPreferences.enabled);
          }
        }
        setCloudReady(true);
        setSyncState('synced');
        setSyncMessage('');
      } catch (error) {
        console.error('Unable to load cloud workspace data:', error);
        if (!active) return;
        setCloudReady(false);
        setSyncState('local');
        setSyncMessage(
          'Cloud data is unavailable. Changes are kept in this account’s local browser storage until the Supabase migration is applied.'
        );
        if (!localData && previousDemoData) setLegacyData(previousDemoData);
      }

      if (!active) return;
      setData(initialData);
      setLoaded(true);
      setAuthChecked(true);
    }

    void initializeDashboard();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!loaded || !userId) return;

    const serializedData = JSON.stringify(data);
    try {
      window.localStorage.setItem(`sarvam-demo-v1:${userId}`, serializedData);
    } catch (error) {
      console.error('Unable to save account data to LocalStorage:', error);
    }

    if (!cloudReady) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      saveQueue.current = saveQueue.current
        .then(async () => {
          if (!active) return;

          const { error } = await createClient()
            .from('sarvam_workspace_state')
            .upsert(
              { user_id: userId, payload: data },
              { onConflict: 'user_id' }
            );

          if (error) throw error;
          if (active) {
            setSyncState('synced');
            setSyncMessage('');
          }
        })
        .catch((error: unknown) => {
          console.error('Unable to sync SARVAM workspace data:', error);
          if (active) {
            setSyncState('error');
            setSyncMessage(
              'Your latest changes are saved locally but could not be synced to Supabase. Use Retry sync when your connection is restored.'
            );
          }
        });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [cloudReady, data, loaded, retryCount, userId]);

  useEffect(() => {
    if (!loaded || !cloudReady || !userId) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const supabase = createClient();

          const taskRows = data.tasks.map((task) => ({
            id: task.id,
            user_id: userId,
            title: task.title,
            description: task.description ?? '',
            due_at: task.date || null,
            priority: task.priority ?? 'normal',
            status: task.done ? 'completed' : 'pending',
            category: task.category ?? 'Personal',
          }));
          const eventRows = data.events.map((calendarEvent) => ({
            id: calendarEvent.id,
            user_id: userId,
            title: calendarEvent.title,
            description: calendarEvent.description ?? '',
            starts_at: new Date(`${calendarEvent.date}T09:00:00`).toISOString(),
            all_day: true,
            category: 'personal',
          }));
          const expenseRows = data.expenses.map((expense) => ({
            id: expense.id,
            user_id: userId,
            title: expense.title,
            description: '',
            amount: expense.amount,
            currency: 'INR',
            category: expense.category ?? 'Other',
            payment_method: expense.paymentMethod ?? 'Other',
            incurred_on:
              expense.date ||
              (() => {
                const now = new Date();
                return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
              })(),
          }));

          if (taskRows.length) {
            const { error } = await supabase
              .from('sarvam_tasks')
              .upsert(taskRows, { onConflict: 'id' });
            if (error) throw error;
          }
          if (eventRows.length) {
            const { error } = await supabase
              .from('sarvam_events')
              .upsert(eventRows, { onConflict: 'id' });
            if (error) throw error;
          }
          if (expenseRows.length) {
            const { error } = await supabase
              .from('sarvam_expenses')
              .upsert(expenseRows, { onConflict: 'id' });
            if (error) throw error;
          }

          const [{ data: existingTasks }, { data: existingEvents }, { data: existingExpenses }] =
            await Promise.all([
              supabase.from('sarvam_tasks').select('id').eq('user_id', userId),
              supabase.from('sarvam_events').select('id').eq('user_id', userId),
              supabase.from('sarvam_expenses').select('id').eq('user_id', userId),
            ]);

          const taskIds = new Set(data.tasks.map((task) => task.id));
          const eventIds = new Set(data.events.map((calendarEvent) => calendarEvent.id));
          const expenseIds = new Set(data.expenses.map((expense) => expense.id));
          const staleTaskIds = (existingTasks ?? [])
            .map((row) => row.id)
            .filter((id) => !taskIds.has(id));
          const staleEventIds = (existingEvents ?? [])
            .map((row) => row.id)
            .filter((id) => !eventIds.has(id));
          const staleExpenseIds = (existingExpenses ?? [])
            .map((row) => row.id)
            .filter((id) => !expenseIds.has(id));

          if (staleTaskIds.length) {
            await supabase.from('sarvam_tasks').delete().in('id', staleTaskIds).eq('user_id', userId);
          }
          if (staleEventIds.length) {
            await supabase.from('sarvam_events').delete().in('id', staleEventIds).eq('user_id', userId);
          }
          if (staleExpenseIds.length) {
            await supabase.from('sarvam_expenses').delete().in('id', staleExpenseIds).eq('user_id', userId);
          }
        } catch (error) {
          console.error('Unable to sync dedicated SARVAM records:', error);
          if (active) {
            setSyncState('error');
            setSyncMessage('Your workspace is saved locally, but dedicated record sync failed.');
          }
        }
      })();
    }, 500);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [cloudReady, data, loaded, retryCount, userId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;

    if (!userId) return;
    try {
      window.localStorage.setItem(`sarvam-theme:${userId}`, theme);
    } catch (error) {
      console.error('Unable to save the SARVAM theme preference:', error);
    }

    if (!cloudReady) return;
    void (async () => {
      try {
        const { error } = await createClient()
          .from('sarvam_user_preferences')
          .upsert(
            {
              user_id: userId,
              theme,
              notification_preferences: { enabled: notificationsEnabled },
            },
            { onConflict: 'user_id' }
          );
        if (error) throw error;
      } catch (error) {
        console.error('Unable to sync the SARVAM theme preference:', error);
        setSyncMessage(
          'Theme saved on this device, but could not sync to Supabase.'
        );
      }
    })();
  }, [cloudReady, notificationsEnabled, theme, userId]);

  const today = localDateKey(new Date());
  const currentMonth = today.slice(0, 7);
  const totalExpenses = data.expenses.reduce(
    (total, expense) => total + expense.amount,
    0
  );
  const monthlyExpenses = data.expenses
    .filter((expense) => expense.date?.startsWith(currentMonth))
    .reduce((total, expense) => total + expense.amount, 0);
  const completedTasks = data.tasks.filter((task) => task.done).length;
  const openTasks = data.tasks.filter((task) => !task.done);
  const monthParts = calendarMonth.split('-').map(Number);
  const year = monthParts[0] ?? new Date().getFullYear();
  const month = monthParts[1] ?? new Date().getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthOffset = new Date(year, month - 1, 1).getDay();
  const numberOfCalendarCells = Math.ceil((daysInMonth + monthOffset) / 7) * 7;
  const visibleCalendarDays = Array.from(
    { length: numberOfCalendarCells },
    (_, index) => {
      const day = new Date(year, month - 1, index - monthOffset + 1);
      return {
        key: localDateKey(day),
        day: day.getDate(),
        inMonth: day.getMonth() === month - 1,
      };
    }
  );

  let calendarEvents: Event[];
  if (calendarView === 'Day') {
    calendarEvents = data.events.filter((event) => event.date === selectedDate);
  } else if (calendarView === 'Week') {
    const selected = new Date(`${selectedDate}T12:00:00`);
    const start = new Date(selected);
    start.setDate(selected.getDate() - selected.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    const startKey = localDateKey(start);
    const endKey = localDateKey(end);
    calendarEvents = data.events.filter(
      (event) => event.date >= startKey && event.date < endKey
    );
  } else {
    calendarEvents = data.events
      .filter((event) => event.date.startsWith(calendarMonth))
      .sort((first, second) => first.date.localeCompare(second.date));
  }

  const taskNotices = data.tasks
    .filter((task) => !task.done && task.date && task.date <= today)
    .map((task) => ({
      id: `task-${task.id}`,
      title: task.date < today ? 'Overdue task' : 'Task due today',
      detail: task.title,
      date: task.date,
    }));
  const eventNotices = data.events
    .filter((event) => event.date >= today)
    .sort((first, second) => first.date.localeCompare(second.date))
    .slice(0, 5)
    .map((event) => ({
      id: `event-${event.id}`,
      title: event.date === today ? 'Event today' : 'Upcoming event',
      detail: event.title,
      date: event.date,
    }));
  const notifications = notificationsEnabled
    ? [...taskNotices, ...eventNotices].sort((a, b) =>
        a.date.localeCompare(b.date)
      )
    : [];

  const totalsByCategory = new Map<string, number>();
  for (const expense of data.expenses) {
    const key = expense.category || 'Other';
    totalsByCategory.set(key, (totalsByCategory.get(key) ?? 0) + expense.amount);
  }
  const expenseCategories = [...totalsByCategory.entries()].sort(
    (first, second) => second[1] - first[1]
  );

  const searchTerm = search.trim().toLocaleLowerCase();
  const taskResults = data.tasks.filter((task) =>
    task.title.toLocaleLowerCase().includes(searchTerm)
  );
  const eventResults = data.events.filter((event) =>
    event.title.toLocaleLowerCase().includes(searchTerm)
  );
  const expenseResults = data.expenses.filter((expense) =>
    expense.title.toLocaleLowerCase().includes(searchTerm)
  );
  const documentResults = documents.filter((document) =>
    document.file_name.toLocaleLowerCase().includes(searchTerm)
  );

  function go(nextPage: Page) {
    setPage(nextPage);
    setTitle('');
    setDescription('');
    setDate('');
    setAmount('');
    setEditingId(null);
    setMessage('');
  }

  function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const id = editingId ?? crypto.randomUUID();

    if (page === 'Tasks') {
      const task: Task = {
        id,
        title: cleanTitle,
        done: data.tasks.find((item) => item.id === id)?.done ?? false,
        date,
        description: description.trim(),
        priority: priority ?? 'normal',
        category: category.trim() || 'Personal',
      };
      setData((current) => ({
        ...current,
        tasks: editingId
          ? current.tasks.map((item) => (item.id === id ? task : item))
          : [...current.tasks, task],
      }));
    } else if (page === 'Calendar' && date) {
      const calendarEvent: Event = {
        id,
        title: cleanTitle,
        date,
        description: description.trim(),
      };
      setData((current) => ({
        ...current,
        events: editingId
          ? current.events.map((item) => (item.id === id ? calendarEvent : item))
          : [...current.events, calendarEvent],
      }));
    } else if (page === 'Expenses' && Number(amount) > 0) {
      const expense: Expense = {
        id,
        title: cleanTitle,
        amount: Number(amount),
        date: date || today,
        category: category.trim() || 'Other',
        paymentMethod,
      };
      setData((current) => ({
        ...current,
        expenses: editingId
          ? current.expenses.map((item) => (item.id === id ? expense : item))
          : [...current.expenses, expense],
      }));
    } else {
      return;
    }

    setTitle('');
    setDescription('');
    setDate('');
    setAmount('');
    setEditingId(null);
  }

  function editEntry(kind: RecordKind, id: string) {
    if (kind === 'tasks') {
      const item = data.tasks.find((task) => task.id === id);
      if (!item) return;
      setPage('Tasks');
      setTitle(item.title);
      setDescription(item.description ?? '');
      setDate(item.date);
      setCategory(item.category ?? 'Personal');
      setPriority(item.priority ?? 'normal');
    } else if (kind === 'events') {
      const item = data.events.find((calendarEvent) => calendarEvent.id === id);
      if (!item) return;
      setPage('Calendar');
      setTitle(item.title);
      setDescription(item.description ?? '');
      setDate(item.date);
    } else {
      const item = data.expenses.find((expense) => expense.id === id);
      if (!item) return;
      setPage('Expenses');
      setTitle(item.title);
      setAmount(String(item.amount));
      setDate(item.date ?? '');
      setCategory(item.category ?? 'Other');
      setPaymentMethod(item.paymentMethod ?? 'Other');
    }
    setEditingId(id);
    setMessage('');
  }

  function removeEntry(kind: RecordKind, id: string) {
    setData((current) => ({
      ...current,
      [kind]: current[kind].filter((item) => item.id !== id),
    }));
  }

  async function signOut() {
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace('/login');
      router.refresh();
    } catch (error) {
      console.error('Unable to sign out:', error);
      setMessage('Sign out failed. Please try again.');
    }
  }

  async function deleteAccountData() {
    const confirmation = window.prompt(
      'Type DELETE to permanently remove all SARVAM data from this account.'
    );
    if (confirmation !== 'DELETE') return;
    if (!window.confirm('This will delete your tasks, events, expenses, documents, profile, and preferences. Continue?')) {
      return;
    }

    try {
      const supabase = createClient();
      await supabase.storage.from('sarvam-documents').remove(
        documents.map((document) => document.storage_path)
      );

      await Promise.all([
        supabase.from('sarvam_tasks').delete().eq('user_id', userId),
        supabase.from('sarvam_events').delete().eq('user_id', userId),
        supabase.from('sarvam_expenses').delete().eq('user_id', userId),
        supabase.from('sarvam_documents').delete().eq('user_id', userId),
        supabase.from('sarvam_notifications').delete().eq('user_id', userId),
        supabase.from('sarvam_workspace_state').delete().eq('user_id', userId),
        supabase.from('sarvam_user_preferences').delete().eq('user_id', userId),
        supabase.from('sarvam_profiles').delete().eq('id', userId),
      ]);

      window.localStorage.removeItem(`sarvam-demo-v1:${userId}`);
      await supabase.auth.signOut();
      router.replace('/login');
      router.refresh();
    } catch (error) {
      console.error('Unable to delete SARVAM account data:', error);
      setMessage('Unable to delete all account data. Please try again.');
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = title.trim();
    setData((current) => ({ ...current, name: displayName }));
    setTitle('');
    setMessage('Profile name saved.');

    if (!cloudReady || !userId) return;
    try {
      const { error } = await createClient()
        .from('sarvam_profiles')
        .upsert(
          { id: userId, display_name: displayName, phone: profilePhone },
          { onConflict: 'id' }
        );
      if (error) throw error;
    } catch (error) {
      console.error('Unable to sync the profile name:', error);
      setMessage('Profile name saved in your workspace, but profile sync failed.');
    }
  }

  function exportReport() {
    const escapeCsv = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ['record_type', 'title', 'date', 'category', 'amount_inr', 'status'],
      ...data.tasks.map((task) => [
        'task',
        task.title,
        task.date,
        task.category ?? '',
        '',
        task.done ? 'completed' : 'open',
      ]),
      ...data.events.map((calendarEvent) => [
        'event',
        calendarEvent.title,
        calendarEvent.date,
        '',
        '',
        'scheduled',
      ]),
      ...data.expenses.map((expense) => [
        'expense',
        expense.title,
        expense.date ?? '',
        expense.category ?? '',
        expense.amount,
        '',
      ]),
    ];
    const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sarvam-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function importLegacyData() {
    if (!legacyData) return;
    if (
      !window.confirm(
        'Import this browser’s previous SARVAM demo data into the signed-in account? The original LocalStorage copy will be kept.'
      )
    ) {
      return;
    }
    setData(legacyData);
    setLegacyData(null);
    setSyncState(cloudReady ? 'checking' : 'local');
    setMessage('Previous demo data imported. The original local copy is unchanged.');
  }

  async function uploadDocument(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    setDocumentMessage('');
    if (!file) return;

    if (!allowedDocumentTypes.has(file.type)) {
      setDocumentMessage('Choose a PDF, image, plain text, or DOCX file.');
      return;
    }
    if (file.size <= 0 || file.size > maxDocumentSize) {
      setDocumentMessage('Files must be smaller than 10 MB.');
      return;
    }
    if (!cloudReady || !userId) {
      setDocumentMessage(
        'Private document storage is unavailable until the Supabase migration is applied.'
      );
      return;
    }

    setUploading(true);
    const supabase = createClient();
    const extension = file.name.includes('.')
      ? file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
      : 'file';
    const storagePath = `${userId}/${crypto.randomUUID()}.${extension || 'file'}`;
    let uploaded = false;

    try {
      const { error: uploadError } = await supabase.storage
        .from('sarvam-documents')
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });
      if (uploadError) throw uploadError;
      uploaded = true;

      const { data: row, error: insertError } = await supabase
        .from('sarvam_documents')
        .insert({
          user_id: userId,
          storage_path: storagePath,
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
        })
        .select('id, file_name, storage_path, mime_type, size_bytes, created_at')
        .single();
      if (insertError) throw insertError;

      setDocuments((current) => [row, ...current]);
      setDocumentMessage('Document uploaded to your private storage.');
    } catch (error) {
      console.error('Unable to upload document:', error);
      setDocumentMessage(
        error instanceof Error
          ? error.message
          : 'Document upload failed. Please try again.'
      );
      if (uploaded) {
        const { error: cleanupError } = await supabase.storage
          .from('sarvam-documents')
          .remove([storagePath]);
        if (cleanupError) {
          console.error('Unable to clean up the failed document upload:', cleanupError);
        }
      }
    } finally {
      setUploading(false);
    }
  }

  async function openDocument(document: DocumentEntry) {
    try {
      const { data: signedUrl, error } = await createClient()
        .storage.from('sarvam-documents')
        .createSignedUrl(document.storage_path, 60);
      if (error) throw error;
      window.open(signedUrl.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      console.error('Unable to open private document:', error);
      setDocumentMessage('Unable to create a private download link.');
    }
  }

  async function deleteDocument(document: DocumentEntry) {
    if (!window.confirm(`Delete "${document.file_name}" permanently?`)) return;
    const supabase = createClient();

    try {
      const { error: storageError } = await supabase.storage
        .from('sarvam-documents')
        .remove([document.storage_path]);
      if (storageError) throw storageError;

      const { error: rowError } = await supabase
        .from('sarvam_documents')
        .delete()
        .eq('id', document.id)
        .eq('user_id', userId);
      if (rowError) throw rowError;

      setDocuments((current) =>
        current.filter((item) => item.id !== document.id)
      );
      setDocumentMessage('Document deleted.');
    } catch (error) {
      console.error('Unable to delete document:', error);
      setDocumentMessage(
        error instanceof Error
          ? error.message
          : 'Document deletion failed. Please try again.'
      );
    }
  }

  if (!authChecked || !loaded) {
    return <main className="auth-loading" aria-live="polite">Checking your login...</main>;
  }

  const monthLabel = new Intl.DateTimeFormat('en', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${calendarMonth}-15T12:00:00`));

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">◈ SARVAM</div>
        <p className="muted sidebar-caption">Everyday life, connected</p>
        <nav aria-label="Main navigation">
          {pages.map((item) => (
            <button
              key={item}
              type="button"
              className={item === page ? 'active' : ''}
              onClick={() => go(item)}
            >
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-account">
          <span className={`sync-dot sync-${syncState}`} />
          <span>
            {syncState === 'synced'
              ? 'Cloud sync on'
              : syncState === 'checking'
                ? 'Checking sync'
                : syncState === 'error'
                  ? 'Sync needs attention'
                  : 'Local-only mode'}
          </span>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">SARVAM / {page}</p>
            <h1 className="page-title">{page}</h1>
          </div>
          <div className="topbar-actions">
            <label className="search-box">
              <span className="visually-hidden">Search your SARVAM data</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks, events, expenses"
              />
            </label>
            <button
              className="profile-chip"
              type="button"
              onClick={() => go('Settings')}
              aria-label="Open your profile settings"
            >
              <span className="profile-avatar" aria-hidden="true">
                {(data.name || userEmail || 'U')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase())
                  .join('')}
              </span>
              <span className="profile-chip-copy">
                <strong>{data.name || 'My profile'}</strong>
                <small>{userEmail}</small>
              </span>
            </button>
            <button
              className="button-secondary theme-toggle"
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <button className="button-secondary" type="button" onClick={signOut}>
              Sign out
            </button>
          </div>
        </header>

        {syncMessage && (
          <section className="notice" role="status">
            <p>{syncMessage}</p>
            {syncState === 'error' && (
              <button
                className="button-secondary"
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
              >
                Retry sync
              </button>
            )}
          </section>
        )}

        {legacyData && (
          <section className="notice notice-import">
            <div>
              <strong>Previous browser data found</strong>
              <p>
                Import the old demo data into this account only if it belongs to
                you. The original LocalStorage copy will be retained.
              </p>
            </div>
            <button type="button" onClick={importLegacyData}>
              Import local data
            </button>
          </section>
        )}

        {message && <p className="notice" role="status">{message}</p>}

        {searchTerm ? (
          <section className="content-section">
            <p className="muted">Search results for “{search.trim()}”</p>
            {!taskResults.length && !eventResults.length && !expenseResults.length && !documentResults.length && (
              <div className="empty-state">No matching tasks, events, or expenses.</div>
            )}
            {taskResults.map((task) => (
              <button
                className="search-result"
                key={`task-${task.id}`}
                type="button"
                onClick={() => { go('Tasks'); setSearch(''); }}
              >
                <span>Task</span><strong>{task.title}</strong>
              </button>
            ))}
            {eventResults.map((calendarEvent) => (
              <button
                className="search-result"
                key={`event-${calendarEvent.id}`}
                type="button"
                onClick={() => { go('Calendar'); setSearch(''); }}
              >
                <span>Event</span><strong>{calendarEvent.title}</strong>
              </button>
            ))}
            {expenseResults.map((expense) => (
              <button
                className="search-result"
                key={`expense-${expense.id}`}
                type="button"
                onClick={() => { go('Expenses'); setSearch(''); }}
              >
                <span>Expense</span><strong>{expense.title}</strong>
              </button>
            ))}
            {documentResults.map((document) => (
              <button
                className="search-result"
                key={`document-${document.id}`}
                type="button"
                onClick={() => { go('Documents'); setSearch(''); }}
              >
                <span>Document</span><strong>{document.file_name}</strong>
              </button>
            ))}
          </section>
        ) : (
          <>
            {page === 'Dashboard' && (
              <>
                <section className="hero">
                  <div>
                    <p className="eyebrow">YOUR PERSONAL OVERVIEW</p>
                    <h2>
                      Welcome{data.name ? `, ${data.name}` : ''}.
                      <br />
                      <em>Make today count.</em>
                    </h2>
                    <p className="muted">
                      {new Intl.DateTimeFormat('en', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      }).format(new Date())}
                    </p>
                  </div>
                  <button type="button" onClick={() => go('Tasks')}>Plan your day</button>
                </section>
                <div className="grid stats-grid">
                  <div className="tile"><span>Open tasks</span><strong>{openTasks.length}</strong></div>
                  <div className="tile"><span>Completed tasks</span><strong>{completedTasks}</strong></div>
                  <div className="tile"><span>Upcoming events</span><strong>{data.events.filter((item) => item.date >= today).length}</strong></div>
                  <div className="tile"><span>This month</span><strong>{formatCurrency(monthlyExpenses)}</strong></div>
                </div>
                <div className="content-grid">
                  <section className="content-section">
                    <div className="section-heading"><h2>Today’s tasks</h2><button className="text-button" onClick={() => go('Tasks')}>View all</button></div>
                    {data.tasks.filter((task) => !task.done && task.date === today).length ? (
                      data.tasks.filter((task) => !task.done && task.date === today).map((task) => (
                        <div className="item" key={task.id}><span>{task.title}</span><span className="tag">{task.priority ?? 'normal'}</span></div>
                      ))
                    ) : <div className="empty-state">No tasks due today.</div>}
                  </section>
                  <section className="content-section">
                    <div className="section-heading"><h2>Coming up</h2><button className="text-button" onClick={() => go('Calendar')}>Calendar</button></div>
                    {data.events.filter((item) => item.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4).map((item) => (
                      <div className="item" key={item.id}><span>{item.title}</span><time>{item.date}</time></div>
                    ))}
                    {!data.events.some((item) => item.date >= today) && <div className="empty-state">No upcoming events.</div>}
                  </section>
                </div>
              </>
            )}

            {(page === 'Tasks' || page === 'Calendar' || page === 'Expenses') && (
              <section className="content-section">
                <p className="muted">
                  {syncState === 'synced'
                    ? 'Synced to your private account.'
                    : 'Stored locally in this browser for this account.'}
                </p>
                <form className="entry-form" onSubmit={submitEntry}>
                  <label>
                    <span>{page === 'Expenses' ? 'Description' : page === 'Calendar' ? 'Event title' : 'Task title'}</span>
                    <input
                      required
                      maxLength={200}
                      placeholder={page === 'Expenses' ? 'Expense description' : page === 'Calendar' ? 'Event title' : 'Task title'}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </label>
                  {page === 'Expenses' ? (
                    <label><span>Amount (INR)</span><input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
                  ) : (
                    <label><span>{page === 'Calendar' ? 'Event date' : 'Due date'}</span><input type="date" required={page === 'Calendar'} value={date} onChange={(event) => setDate(event.target.value)} /></label>
                  )}
                  {page === 'Expenses' && (
                    <label><span>Date</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
                  )}
                  {page === 'Tasks' && (
                    <label><span>Priority</span><select value={priority} onChange={(event) => setPriority(event.target.value as Task['priority'])}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                  )}
                  {(page === 'Tasks' || page === 'Expenses') && (
                    <label><span>Category</span><input maxLength={60} value={category} onChange={(event) => setCategory(event.target.value)} /></label>
                  )}
                  {page === 'Expenses' && (
                    <label><span>Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>Other</option><option>Cash</option><option>Card</option><option>UPI</option><option>Bank transfer</option></select></label>
                  )}
                  {(page === 'Tasks' || page === 'Calendar') && (
                    <label className="form-wide"><span>Notes</span><textarea maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
                  )}
                  <div className="form-actions">
                    <button type="submit">{editingId ? 'Save changes' : 'Add'}</button>
                    {editingId && <button className="button-secondary" type="button" onClick={() => { setEditingId(null); setTitle(''); setDescription(''); }}>Cancel</button>}
                  </div>
                </form>

                {page === 'Tasks' && (
                  data.tasks.map((task) => (
                    <div className="item item-rich" key={task.id}>
                      <label className="task-label">
                        <input type="checkbox" checked={task.done} onChange={() => setData((current) => ({ ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...item, done: !item.done } : item) }))} />
                        <span className={task.done ? 'done' : ''}>{task.title}{task.date && ` · ${task.date}`}</span>
                      </label>
                      <span className="tag">{task.priority ?? 'normal'}</span>
                      <button className="button-secondary" type="button" onClick={() => editEntry('tasks', task.id)}>Edit</button>
                      <button className="button-secondary danger" type="button" onClick={() => removeEntry('tasks', task.id)}>Delete</button>
                    </div>
                  ))
                )}
                {page === 'Calendar' && (
                  <>
                    <div className="calendar-toolbar">
                      <div className="view-switch">{(['Month', 'Week', 'Day'] as const).map((view) => <button key={view} className={calendarView === view ? 'selected' : ''} type="button" onClick={() => setCalendarView(view)}>{view}</button>)}</div>
                      <div className="calendar-navigation">
                        <button className="button-secondary" type="button" onClick={() => setCalendarMonth((current) => { const [year, month] = current.split('-').map(Number); return localDateKey(new Date(year, month - 2, 1)).slice(0, 7); })}>Previous</button>
                        <strong>{calendarView === 'Month' ? monthLabel : selectedDate}</strong>
                        <button className="button-secondary" type="button" onClick={() => setCalendarMonth((current) => { const [year, month] = current.split('-').map(Number); return localDateKey(new Date(year, month, 1)).slice(0, 7); })}>Next</button>
                      </div>
                    </div>
                    {calendarView === 'Month' && (
                      <div className="calendar-grid">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <strong className="calendar-weekday" key={day}>{day}</strong>)}
                        {visibleCalendarDays.map((day) => {
                          const count = data.events.filter((item) => item.date === day.key).length;
                          return <button key={day.key} type="button" className={`calendar-day${day.inMonth ? '' : ' outside-month'}${selectedDate === day.key ? ' selected' : ''}`} onClick={() => { setSelectedDate(day.key); setDate(day.key); }}><span>{day.day}</span>{count > 0 && <small>{count} event{count === 1 ? '' : 's'}</small>}</button>;
                        })}
                      </div>
                    )}
                    {calendarView !== 'Month' && (
                      <input className="calendar-date-picker" aria-label="Select calendar date" type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} />
                    )}
                    {calendarEvents.map((calendarEvent) => (
                      <div className="item" key={calendarEvent.id}><span>{calendarEvent.title} · {calendarEvent.date}</span><button className="button-secondary" type="button" onClick={() => editEntry('events', calendarEvent.id)}>Edit</button><button className="button-secondary danger" type="button" onClick={() => removeEntry('events', calendarEvent.id)}>Delete</button></div>
                    ))}
                    {!calendarEvents.length && <div className="empty-state">No events in this view.</div>}
                  </>
                )}
                {page === 'Expenses' && (
                  <>
                    <div className="expense-summary"><h2>This month: {formatCurrency(monthlyExpenses)}</h2><p className="muted">All time: {formatCurrency(totalExpenses)}</p></div>
                    {expenseCategories.map(([name, value]) => (
                      <div className="category-row" key={name}><span>{name}</span><strong>{formatCurrency(value)}</strong><div className="bar-track"><span style={{ width: `${totalExpenses ? (value / totalExpenses) * 100 : 0}%` }} /></div></div>
                    ))}
                    {data.expenses.map((expense) => (
                      <div className="item" key={expense.id}><span>{expense.title} · {formatCurrency(expense.amount)} · {expense.date ?? 'Date not set'}</span><button className="button-secondary" type="button" onClick={() => editEntry('expenses', expense.id)}>Edit</button><button className="button-secondary danger" type="button" onClick={() => removeEntry('expenses', expense.id)}>Delete</button></div>
                    ))}
                    {!data.expenses.length && <div className="empty-state">No expenses yet.</div>}
                  </>
                )}
              </section>
            )}

            {page === 'Assistant' && (
              <section className="content-section">
                <h2>Personal assistant</h2>
                <p className="muted">Local demo assistant. No external AI provider is connected.</p>
                <form onSubmit={(event) => { event.preventDefault(); const question = title.toLocaleLowerCase(); if (question.includes('expense') || question.includes('spend')) setReply(`You have spent ${formatCurrency(monthlyExpenses)} this month.`); else if (question.includes('event') || question.includes('calendar')) setReply(`You have ${data.events.filter((item) => item.date >= today).length} upcoming events.`); else setReply(`You have ${openTasks.length} open tasks. Visit Tasks to manage them.`); setTitle(''); }}>
                  <label className="assistant-input"><span className="visually-hidden">Ask a question about your SARVAM data</span><input required maxLength={500} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ask about your tasks, events, or expenses" /></label>
                  <button type="submit">Ask</button>
                </form>
                {reply && <div className="assistant-reply" role="status">{reply}</div>}
                <p className="muted">Assistant answers use your currently loaded dashboard data and are not AI-generated.</p>
              </section>
            )}

            {page === 'Documents' && (
              <section className="content-section">
                <div className="section-heading"><div><h2>Private document vault</h2><p className="muted">PDF, image, text, and DOCX files up to 10 MB. Files stay in a private Supabase bucket.</p></div></div>
                <label className="upload-control">
                  <span>{uploading ? 'Uploading…' : 'Choose a document'}</span>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx" disabled={uploading} onChange={(event) => void uploadDocument(event)} />
                </label>
                {documentMessage && <p role="status" className="muted">{documentMessage}</p>}
                {documents.map((document) => (
                  <div className="item" key={document.id}>
                    <div><strong>{document.file_name}</strong><small>{formatFileSize(document.size_bytes)} · {new Date(document.created_at).toLocaleDateString()}</small></div>
                    <button className="button-secondary" type="button" onClick={() => void openDocument(document)}>Open</button>
                    <button className="button-secondary danger" type="button" onClick={() => void deleteDocument(document)}>Delete</button>
                  </div>
                ))}
                {!documents.length && <div className="empty-state">No private documents uploaded.</div>}
              </section>
            )}

            {page === 'Reports' && (
              <section className="content-section">
                <div className="section-heading"><h2>Personal reports</h2><button className="button-secondary" type="button" onClick={exportReport}>Export CSV</button></div>
                <div className="grid stats-grid">
                  <div className="tile"><span>Task completion</span><strong>{data.tasks.length ? Math.round((completedTasks / data.tasks.length) * 100) : 0}%</strong></div>
                  <div className="tile"><span>Tasks completed</span><strong>{completedTasks}/{data.tasks.length}</strong></div>
                  <div className="tile"><span>Monthly expenses</span><strong>{formatCurrency(monthlyExpenses)}</strong></div>
                </div>
                <h3>Expense categories · all time</h3>
                {expenseCategories.map(([name, value]) => <div className="category-row" key={name}><span>{name}</span><strong>{formatCurrency(value)}</strong><div className="bar-track"><span style={{ width: `${totalExpenses ? (value / totalExpenses) * 100 : 0}%` }} /></div></div>)}
                {!expenseCategories.length && <div className="empty-state">Reports will appear as you add tasks and expenses.</div>}
              </section>
            )}

            {page === 'Notifications' && (
              <section className="content-section">
                <h2>Upcoming and due</h2>
                <p className="muted">
                  {notificationsEnabled
                    ? 'Generated from your real tasks and calendar entries; no placeholder notifications.'
                    : 'Notifications are disabled in Settings.'}
                </p>
                {notifications.map((notice) => <div className="item" key={notice.id}><div><strong>{notice.title}</strong><p>{notice.detail}</p></div><time>{notice.date}</time></div>)}
                {!notifications.length && <div className="empty-state">You have no due tasks or upcoming events.</div>}
              </section>
            )}

            {page === 'Settings' && (
              <section className="content-section settings-section">
                <h2>Profile and account</h2>
                <form onSubmit={saveProfile}>
                  <label><span>Display name</span><input maxLength={100} placeholder={data.name || 'Your name'} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
                  <label><span>Phone number</span><input type="tel" autoComplete="tel" maxLength={30} placeholder="Add a phone number" value={profilePhone} onChange={(event) => setProfilePhone(event.target.value)} /></label>
                  <button type="submit">Save profile</button>
                </form>
                <p>Email: <strong>{userEmail || 'Unavailable'}</strong></p>
                <p>Cloud sync: <strong>{syncState === 'synced' ? 'Connected' : 'Local-only'}</strong></p>
                <p className="muted">Local workspace cache is account-specific. Signing out does not delete your data.</p>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={notificationsEnabled}
                    onChange={(event) => setNotificationsEnabled(event.target.checked)}
                  />
                  <span>Enable generated due-task and upcoming-event notifications</span>
                </label>
                <Link href="/forgot-password">Reset password</Link>
                <button className="button-secondary settings-signout" type="button" onClick={signOut}>Sign out</button>
                <button className="button-secondary danger" type="button" onClick={() => void deleteAccountData()}>
                  Delete SARVAM data
                </button>
              </section>
            )}
          </>
        )}

        <footer className="app-footer">© SARVAM · Everything You Need, Connected.</footer>
      </main>
    </div>
  );
}
