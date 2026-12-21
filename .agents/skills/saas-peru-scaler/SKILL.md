---
name: saas-peru-scaler
description: >-
  Orquestación de agentes especialistas para proponer mejoras, auditar UX/seguridad y escalar
  Plasma CFO como SaaS de finanzas personales en Perú (banca retail SBS, Yape, Plin, TCEA,
  multi-banco Scotiabank/Interbank/BCP y migración a backend). Úsalo cuando el usuario pida
  propuestas de producto, auditoría integral o roadmap de escalamiento del SaaS.
---

# SaaS Perú Scaler — Comité de Agentes de Producto, Arquitectura, UX y Finanzas

Cuando el usuario solicite escalar **Plasma CFO**, proponer nuevas funcionalidades o auditar el producto, define e invoca en paralelo (`define_subagent` + `invoke_subagent`) este comité de 4 especialistas de solo lectura (`EnableWriteTools: false`):

1. **`saas-product-strategist` (Head of Product Fintech LatAm/Perú):**
   - Evalúa activación, retención diaria (hábito de registro Yape/Plin), diferenciación en Perú, modelo freemium/pro y métrica *North Star*.
2. **`saas-architecture-scaler` (Principal Software & Security Architect):**
   - Audita seguridad del cliente (`localStorage`, Gist, Web Crypto), diseña migración a Supabase/PostgreSQL con Row Level Security (RLS), sincronización offline-first, cumplimiento de requisitos técnicos de la Ley 29733 (Perú) y empaquetado Capacitor Android para lectura opcional de notificaciones.
3. **`ux-uix-auditor` (Senior Design Engineer):**
   - Audita cada pestaña contra la skill global `ux-uix-pro-max` (regla de los 3 segundos, cifras Hero `tabular-nums`, radios concéntricos, áreas táctiles `>= 44px`, cero `transition: all`, accesibilidad ARIA/WCAG AA).
4. **`peru-finance-domain-advisor` (Especialista Banca Retail Peruana & SBS):**
   - Audita fórmulas CFO (`store.js`, `peru.js`), TCEA, desgravamen, fechas de cierre vs. pago, gratificaciones (Jul/Dic), CTS (May/Nov), 5ta categoría y flujos reales de Yape/Plin/bancos peruanos.

## Reglas de Síntesis Ejecutiva
- Consolida los hallazgos de los 4 agentes en una **Matriz Priorizada (Impacto vs. Esfuerzo)** sin duplicar puntos.
- Distingue siempre hechos verificados en el código de supuestos de mercado. Recordar que en Perú **no existe API pública** de bancos/Yape/Plin para cuentas personales (las vías reales son captura rápida, parser de texto/notificación, importación CSV/estado de cuenta o `NotificationListenerService` en app Android nativa con permiso explícito).
