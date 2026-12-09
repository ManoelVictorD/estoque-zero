import { z } from "zod";

// Limites de tamanho (baseline A9/A20): nada sem teto.
const NAME_MAX = 120;
const TEXT_MAX = 200;
const SKU_MAX = 40;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("E-mail inválido.")
  .max(160);

export const passwordSchema = z
  .string()
  .min(12, "A senha precisa ter no mínimo 12 caracteres.")
  .max(128, "A senha é longa demais.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const signupSchema = z.object({
  storeName: z.string().trim().min(2, "Informe o nome da loja.").max(NAME_MAX),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, "O identificador só aceita letras, números e hífen."),
  email: emailSchema,
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

export const productCreateSchema = z.object({
  sku: z.string().trim().min(1).max(SKU_MAX).optional(),
  name: z.string().trim().min(1, "Informe o nome do produto.").max(NAME_MAX),
  unit: z.string().trim().min(1).max(20).default("un"),
  category: z.string().trim().max(60).nullable().optional(),
  priceCents: z.number().int().min(0).max(999_999_999).default(0),
  stock: z.number().int().min(0).max(1_000_000).default(0),
  minStock: z.number().int().min(0).max(1_000_000).default(0),
});

export const productUpdateSchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  category: z.string().trim().max(60).nullable().optional(),
  priceCents: z.number().int().min(0).max(999_999_999).optional(),
  minStock: z.number().int().min(0).max(1_000_000).optional(),
});

export const movementSchema = z.object({
  productId: z.string().trim().min(1).max(64),
  type: z.enum(["in", "out"]),
  quantity: z.number().int().min(1, "A quantidade mínima é 1.").max(100_000),
  reason: z.string().trim().max(TEXT_MAX).default(""),
});

export const settingsSchema = z.object({
  name: z.string().trim().min(2).max(NAME_MAX).optional(),
  whatsappNumber: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(
      (v) => v === null || v === undefined || /^\+[1-9]\d{7,14}$/.test(v),
      "O WhatsApp precisa estar no formato E.164, ex.: +5511999999999.",
    ),
  alertsEnabled: z.boolean().optional(),
});

export const paginationSchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["all", "low", "out", "ok"]).optional(),
  productId: z.string().trim().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).max(100_000).optional(),
});

export const alertsQuerySchema = z.object({
  status: z.enum(["active", "resolved", "all"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).max(100_000).optional(),
});
