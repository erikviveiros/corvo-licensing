export interface User {
  id: string;
  email: string;
  name?: string | null;
  role: "user" | "admin";
  emailVerified?: string | null;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface Plan {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  priceCents: number;
  interval: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  durationDays: number;
  features?: Record<string, any>;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface License {
  id: string;
  key: string;
  userId: string;
  planId: string;
  status: "ACTIVE" | "EXPIRED" | "REVOKED" | "PENDING";
  activatedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  revokedReason?: string | null;
  deviceFingerprint?: string | null;
  lastHeartbeatAt?: string | null;
  createdAt: string;
  updatedAt: string;
  plan?: Plan;
  user?: {
    id: string;
    email: string;
    name?: string | null;
  };
}

export interface WebhookEvent {
  id: string;
  provider: "KIRVANO" | "CAKTO" | "MANUAL";
  eventType: string;
  externalId: string;
  payload: Record<string, any>;
  processed: boolean;
  processedAt?: string | null;
  errorMessage?: string | null;
  userId?: string | null;
  createdAt: string;
}

export interface WebhookProductMap {
  id: string;
  provider: "KIRVANO" | "CAKTO";
  productId: string;
  planId: string;
  plan?: Plan;
}