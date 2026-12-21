import { ActiveTab } from '../components/Header.js';

export const NAV_ORDER_STORAGE_KEY = 'chronos_nav_order';
export const NAV_ORDER_CHANGED_EVENT = 'chronos_nav_order_changed';

export const DEFAULT_MAIN_NAV_ORDER: ActiveTab[] = [
  'appointments',
  'calendar',
  'todos',
  'projects',
  'goals',
  'kanban',
  'timezone',
  'timer',
  'contacts',
  'prompt',
  'outlook',
  'notes',
  'birthdays',
  'subscriptions'
];

export function normalizeNavOrder(stored: unknown): ActiveTab[] {
  if (!Array.isArray(stored)) {
    return [...DEFAULT_MAIN_NAV_ORDER];
  }
  const validSet = new Set<ActiveTab>(DEFAULT_MAIN_NAV_ORDER);
  const seen = new Set<ActiveTab>();
  const result: ActiveTab[] = [];

  for (const raw of stored) {
    if (typeof raw === 'string' && validSet.has(raw as ActiveTab) && !seen.has(raw as ActiveTab)) {
      seen.add(raw as ActiveTab);
      result.push(raw as ActiveTab);
    }
  }

  for (const id of DEFAULT_MAIN_NAV_ORDER) {
    if (!seen.has(id)) {
      result.push(id);
    }
  }

  return result;
}

export function loadNavOrder(): ActiveTab[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...DEFAULT_MAIN_NAV_ORDER];
    }
    const raw = window.localStorage.getItem(NAV_ORDER_STORAGE_KEY);
    if (!raw) return [...DEFAULT_MAIN_NAV_ORDER];
    return normalizeNavOrder(JSON.parse(raw));
  } catch {
    return [...DEFAULT_MAIN_NAV_ORDER];
  }
}

export function saveNavOrder(order: ActiveTab[]): ActiveTab[] {
  const normalized = normalizeNavOrder(order);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(NAV_ORDER_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(NAV_ORDER_CHANGED_EVENT, { detail: normalized }));
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function reorderNavItems(order: ActiveTab[], draggedId: ActiveTab, targetId: ActiveTab): ActiveTab[] {
  if (draggedId === targetId) return order;
  const fromIdx = order.indexOf(draggedId);
  const toIdx = order.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return order;

  const next = [...order];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}
