'use client';

import { Crosshair, Flame, HeartPulse, Hexagon, HousePlus, Radar, ShieldCheck, Truck, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { Performative, Role, UnitId } from './model';
import { msgColors, unitRole } from './model';

export const roleIcons: Record<Role, LucideIcon> = {
  command: ShieldCheck, scout: Radar, medical: HeartPulse, fire: Flame, logistics: Truck, shelter: HousePlus, rescue: Crosshair,
};

export function RoleIcon({ profile, size = 36 }: { profile: { id: UnitId }; size?: number }) {
  const role = unitRole(profile.id);
  const Icon = roleIcons[role];
  return <span className="role-icon" style={{ '--role-color': `var(--role-${role})`, width: size, height: size } as CSSProperties}><Icon size={Math.round(size * .48)} strokeWidth={1.8} aria-hidden="true"/></span>;
}

export function Logo() {
  return <span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 36 36" fill="none"><path d="M18 3.5 30.6 10.7v14.6L18 32.5 5.4 25.3V10.7Z" stroke="currentColor" strokeWidth="1.4"/><path d="m18 9.5 7.4 4.2v8.6L18 26.5l-7.4-4.2v-8.6Z" stroke="currentColor" strokeWidth="1.15" opacity=".7"/><path d="m18 13 4.2 5-4.2 5-4.2-5Z" fill="currentColor"/><circle cx="30.6" cy="10.7" r="2.1" fill="currentColor"/></svg></span>;
}

export function MessageBadge({ type }: { type: Performative }) {
  return <span className="message-badge" style={{ '--message-color': msgColors[type] } as CSSProperties}>{type}</span>;
}

export function SectionTitle({ icon: Icon, children, action }: { icon?: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return <header className="section-title"><h2>{Icon && <Icon size={17} aria-hidden="true"/>}{children}</h2>{action}</header>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Hexagon size={20}/>{children}</div>;
}
