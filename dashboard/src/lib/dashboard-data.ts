export type Task = {
  id: string;
  title: string;
  done: boolean;
  date: string;
  description?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  category?: string;
};

export type Expense = {
  id: string;
  title: string;
  amount: number;
  date?: string;
  category?: string;
  paymentMethod?: string;
};

export type Event = {
  id: string;
  title: string;
  date: string;
  description?: string;
};

export type DashboardData = {
  name: string;
  tasks: Task[];
  expenses: Expense[];
  events: Event[];
};

export const emptyDashboardData: DashboardData = {
  name: '',
  tasks: [],
  expenses: [],
  events: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseDashboardData(value: unknown): DashboardData | null {
  let parsed = value;

  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }

  if (!isRecord(parsed)) return null;

  const tasks: Task[] = [];
  if (Array.isArray(parsed.tasks)) {
    for (const item of parsed.tasks) {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.title !== 'string' ||
        typeof item.done !== 'boolean'
      ) {
        continue;
      }

      tasks.push({
        id: item.id,
        title: item.title,
        done: item.done,
        date: typeof item.date === 'string' ? item.date : '',
        ...(typeof item.description === 'string'
          ? { description: item.description }
          : {}),
        ...(item.priority === 'low' ||
        item.priority === 'normal' ||
        item.priority === 'high' ||
        item.priority === 'urgent'
          ? { priority: item.priority }
          : {}),
        ...(typeof item.category === 'string'
          ? { category: item.category }
          : {}),
      });
    }
  }

  const expenses: Expense[] = [];
  if (Array.isArray(parsed.expenses)) {
    for (const item of parsed.expenses) {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.title !== 'string' ||
        typeof item.amount !== 'number' ||
        !Number.isFinite(item.amount) ||
        item.amount <= 0
      ) {
        continue;
      }

      expenses.push({
        id: item.id,
        title: item.title,
        amount: item.amount,
        ...(typeof item.date === 'string' ? { date: item.date } : {}),
        ...(typeof item.category === 'string'
          ? { category: item.category }
          : {}),
        ...(typeof item.paymentMethod === 'string'
          ? { paymentMethod: item.paymentMethod }
          : {}),
      });
    }
  }

  const events: Event[] = [];
  if (Array.isArray(parsed.events)) {
    for (const item of parsed.events) {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.title !== 'string' ||
        typeof item.date !== 'string'
      ) {
        continue;
      }

      events.push({
        id: item.id,
        title: item.title,
        date: item.date,
        ...(typeof item.description === 'string'
          ? { description: item.description }
          : {}),
      });
    }
  }

  return {
    name: typeof parsed.name === 'string' ? parsed.name : '',
    tasks,
    expenses,
    events,
  };
}
