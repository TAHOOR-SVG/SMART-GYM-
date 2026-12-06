export interface PendingIntegrationDescriptor {
  id: 'hardware' | 'ai_coach';
  name: string;
  stage: string;
  statusLabel: string;
  description: string;
}

export const PENDING_INTEGRATIONS: Record<
  PendingIntegrationDescriptor['id'],
  PendingIntegrationDescriptor
> = {
  hardware: {
    id: 'hardware',
    name: 'ESP32-C3 Machine Controller',
    stage: 'Hardware Link',
    statusLabel: 'ESP32-C3 Safety Guard Active',
    description:
      'Physical selector-pin actuation requires a paired, online ESP32-C3 controller passing all 8 safety interlocks. Visit Machine Control to pair a unit.',
  },
  ai_coach: {
    id: 'ai_coach',
    name: 'Gemini AI Fitness Coach',
    stage: 'Server-Side API',
    statusLabel: 'Gemini AI Coach Service',
    description:
      'Conversational coaching and progression analysis require server-side GEMINI_API_KEY configuration and authenticated workout context.',
  },
};
