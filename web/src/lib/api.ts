export type Me = {
  user: { id: string; email: string; role: "owner" | "operator" } | null;
  tenant: {
    id: string;
    name: string;
    slug: string;
    whatsapp_number: string | null;
    alerts_enabled: boolean;
  } | null;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  category: string | null;
  price_cents: number;
  stock: number;
  min_stock: number;
  created_at: string;
};

export type Movement = {
  id: string;
  product_id: string;
  type: "in" | "out";
  quantity: number;
  reason: string;
  created_by: string | null;
  created_at: string;
  product_name?: string;
  product_sku?: string;
};

export type Alert = {
  id: string;
  product_id: string;
  status: "active" | "resolved";
  threshold: number;
  stock_at_trigger: number;
  created_at: string;
  resolved_at: string | null;
  notified_at: string | null;
  product_name?: string;
  product_sku?: string;
};

export type DashboardData = {
  stats: {
    totalProducts: number;
    lowStock: number;
    outOfStock: number;
    stockValueCents: number;
    movementsToday: number;
    activeAlerts: number;
  };
  lowStock: Product[];
  outOfStock: Product[];
  recentMovements: Movement[];
  perDay: { day: string; entradas: number; saidas: number }[];
};

function qs(params: Record<string, string | undefined>): string {
  // URLSearchParams serializaria undefined como a string "undefined" —
  // filtrar valores ausentes antes de montar a query.
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  );
  return new URLSearchParams(entries).toString();
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (body as { error?: string }).error ??
        (res.status === 401
          ? "E-mail ou senha incorretos."
          : "Não foi possível concluir agora. Tente de novo em instantes."),
    );
  }
  return body as T;
}

export const api = {
  me: () => req<Me>("/api/auth/me"),
  login: (email: string, password: string) =>
    req<{ ok: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  dashboard: () => req<DashboardData>("/api/dashboard"),
  products: (params: { q?: string; status?: string } = {}) => {
    const query = qs(params);
    return req<{ products: Product[]; total: number }>(`/api/products${query ? `?${query}` : ""}`);
  },
  createProduct: (input: Record<string, unknown>) =>
    req<{ product: Product }>("/api/products", { method: "POST", body: JSON.stringify(input) }),
  updateProduct: (id: string, input: Record<string, unknown>) =>
    req<{ product: Product }>(`/api/products/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteProduct: (id: string) => req<{ ok: boolean }>(`/api/products/${id}`, { method: "DELETE" }),
  movements: (params: { productId?: string } = {}) => {
    const query = qs(params);
    return req<{ movements: Movement[]; total: number }>(`/api/movements${query ? `?${query}` : ""}`);
  },
  createMovement: (input: Record<string, unknown>) =>
    req<{ movement: Movement; product: Product }>("/api/movements", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  alerts: (status = "all") =>
    req<{ alerts: Alert[]; total: number }>(`/api/alerts?status=${status}`),
  resolveAlert: (id: string) =>
    req<{ ok: boolean }>(`/api/alerts/${id}/resolve`, { method: "POST" }),
  resendAlert: (id: string) =>
    req<{ ok: boolean }>(`/api/alerts/${id}/resend`, { method: "POST" }),
  settings: (input: Record<string, unknown>) =>
    req<{ tenant: Me["tenant"] }>("/api/settings", { method: "PATCH", body: JSON.stringify(input) }),
  auditLog: () => req<{ entries: Record<string, unknown>[] }>("/api/audit-log"),
  exportAccount: () => req<Record<string, unknown>>("/api/account/export"),
};

export function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDay(isoDay: string): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
