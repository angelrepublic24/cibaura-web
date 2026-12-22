"use client";

import { createContext, createElement, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

const key = "cibaura-menu-display";
const eventName = "cibaura:menu-display";
type Language = "en" | "es";
type Style = "symbol" | "code";
let fallback: string | undefined;
function defaultPreference() {
  return typeof navigator !== "undefined" && /^es(?:-|$)/i.test(navigator.language)
    ? "es-symbol"
    : "en-symbol";
}
function read() {
  if (fallback !== undefined) return fallback;
  try {
    const value = localStorage.getItem(key);
    return value && /^(en|es)-(code|symbol)$/.test(value) ? value : defaultPreference();
  } catch {
    return defaultPreference();
  }
}
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(eventName, refresh);
  window.addEventListener("languagechange", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(eventName, refresh);
    window.removeEventListener("languagechange", refresh);
  };
}
function save(language: Language, style: Style) {
  const value = language + "-" + style;
  try {
    localStorage.setItem(key, value);
    fallback = undefined;
  } catch {
    fallback = value;
  }
  window.dispatchEvent(new Event(eventName));
}
// One browser subscription per page, even when a results grid has hundreds of labels.
// Server and hydration share the same initial value. Browser preferences win after mount.
const DisplayContext = createContext("en-symbol");
export function DisplayPreferences({ children }: { children: ReactNode }) {
  const value = useSyncExternalStore(subscribe, read, () => "en-symbol");
  useEffect(() => {
    document.documentElement.lang = value.startsWith("es-") ? "es" : "en";
  }, [value]);
  return createElement(DisplayContext.Provider, { value }, children);
}
export function useMenuPreferences() {
  const value = useContext(DisplayContext);
  return { es: value.startsWith("es-"), code: value.endsWith("-code"), save };
}
const labels: Record<string, string> = {
  "My trips": "Mis viajes",
  Rentals: "Reservas",
  Favorites: "Favoritos",
  Agencies: "Agencias",
  "My account": "Mi cuenta",
  "Identity verification": "Verificación de identidad",
  "Payment methods": "Métodos de pago",
  Notifications: "Notificaciones",
  Preferences: "Preferencias",
  "Security & privacy": "Seguridad y privacidad",
  Security: "Seguridad",
  "Privacy & account": "Privacidad y cuenta",
  "Language & currency": "Idioma y moneda",
  "Start hosting": "Publicar vehículos",
  "List my car": "Publicar mi carro",
  "Register an agency": "Registrar una agencia",
  Support: "Soporte",
  "Help & support": "Ayuda y soporte",
  Customer: "Cliente",
  "Personal settings": "Ajustes personales",
  Explore: "Explorar",
  Bookings: "Reservas",
  Account: "Cuenta",
  "My account details": "Datos de mi cuenta",
  "View and edit profile": "Ver y editar perfil",
  "Documents, payments, security and language":
    "Documentos, pagos, seguridad e idioma",
  "License & documents": "Licencia y documentos",
  Profile: "Perfil",
  "Back to account": "Volver a Cuenta",
  "Personal details": "Datos personales",
  "Cards for your bookings": "Tarjetas para tus reservas",
  Activity: "Actividad",
  "Back to settings": "Volver a Ajustes",
  "No bookings yet": "Aún no tienes reservas",
  "Messages appear here when you book a car.":
    "Al reservar un carro, aquí podrás contactar a la agencia.",
  "Choose a booking": "Elige una reserva",
  "Search by car or agency": "Buscar por carro o agencia",
  "No matches": "Sin resultados",
  "Sign Out": "Cerrar sesión",
  "Sign out?": "¿Cerrar sesión?",
  "You can still browse cars and agencies.":
    "Podrás seguir explorando carros y agencias.",
  Cancel: "Cancelar",
  "Switch to customer": "Cambiar a cliente",
  "Switch to admin console": "Ir a administración",
  "Switch to agency workspace": "Ir al panel de trabajo",
  "Platform settings": "Ajustes de plataforma",
  Overview: "Resumen",
  Requests: "Solicitudes",
  Calendar: "Calendario",
  Fleet: "Flota",
  Earnings: "Ingresos",
  Messages: "Mensajes",
  "Walk-in sale": "Venta presencial",
  Branches: "Sucursales",
  "Delivery zones": "Zonas de entrega",
  "Agency account": "Cuenta de agencia",
  "Host account": "Cuenta de anfitrión",
  "Agency settings": "Ajustes de la agencia",
  Manage: "Administrar",
  "Team & permissions": "Equipo y permisos",
  "My permissions": "Mis permisos",
  "Pickups & returns": "Entregas y devoluciones",
  Orders: "Órdenes",
  Claims: "Reclamos",
  Reports: "Reportes",
  Applications: "Solicitudes",
  Revenue: "Ingresos",
  Payouts: "Retiros",
  "Payout accounts": "Cuentas de cobro",
  Admins: "Administradores",
  Users: "Usuarios",
  "Customer KYC": "Identidad de clientes",
  People: "Personas",
  Operation: "Operaciones",
  Supply: "Oferta",
  Money: "Finanzas",
  "Admin console": "Administración",
  Settings: "Ajustes",
  General: "General",
  Platform: "Plataforma",
  Contracts: "Contratos",
  Integrations: "Integraciones",
  "Reference data": "Datos de referencia",
  Catalog: "Catálogo",
  Geo: "Geografía",
};
const english = (value: string) => value;
const spanish = (value: string) => Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] ?? value : value;
export function useMenuText() {
  return useMenuPreferences().es ? spanish : english;
}
