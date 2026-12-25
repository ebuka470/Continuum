import { z } from 'zod';

export const uuidSchema = z.string().uuid();
export const platformSchema = z.enum(['chatgpt','claude','gemini','user','other']);
export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(4000).optional().default(''),
  goal: z.string().max(4000).optional().default('')
});
export const decisionCreateSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().max(12000).optional().default(''),
  category: z.string().trim().min(1).max(80).optional().default('general'),
  source_platform: platformSchema.optional().default('user'),
  source_conversation: z.string().max(500).optional(),
  reason: z.string().max(4000).optional().default(''),
  confidence: z.number().min(0).max(1).optional()
});
export const ingestSchema = z.object({
  consent: z.literal(true),
  workspace_id: uuidSchema,
  source_platform: platformSchema,
  source_conversation: z.string().max(500).optional(),
  content: z.string().min(1).max(100000),
  metadata: z.object({
    capture_method: z.string().max(40).optional(),
    client_version: z.string().max(40).optional(),
    device_id: uuidSchema.optional()
  }).strict().optional().default({})
});
export const contextSchema = z.object({
  workspace_id: uuidSchema,
  task: z.string().trim().min(1).max(4000),
  target_platform: z.enum(['chatgpt','claude','gemini','generic']).optional().default('generic'),
  max_items: z.number().int().min(5).max(100).optional().default(35)
});
export const resolveDriftSchema = z.object({
  resolution: z.enum(['kept_existing','approved_change','dismissed','deferred']),
  resolution_note: z.string().max(4000).optional().default('')
});
