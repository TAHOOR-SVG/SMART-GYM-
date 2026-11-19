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
    stage: 'Stage 03',
    statusLabel: 'Device Disconnected · Hardware Pending',
    description:
      'Physical selector-pin actuation, live rep counting, and motor acknowledgements require an active ESP32-C3 hardware link.',
  },
  ai_coach: {
    id: 'ai_coach',
    name: 'Gemini AI Fitness Coach',
    stage: 'Stage 03',
    statusLabel: 'AI Connectivity Pending',
    description:
      'Conversational coaching responses and automated progression analysis will connect to Gemini server-side endpoints in Stage 03.',
  },
};
