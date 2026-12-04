import express from 'express';
import { z } from 'zod';

const inactiveQuerySchema = z.object({
  businessId: z.string().trim().min(1, 'businessId es obligatorio'),
  days: z.coerce.number().refine(val => val === 30 || val === 60, {
    message: 'days debe ser 30 o 60'
  }).default(30)
});

export function createOwnerRouter({ dataProvider }) {
  const router = express.Router();

  router.get('/inactive-clients', async (req, res, next) => {
    try {
      const parsed = inactiveQuerySchema.safeParse({
        businessId: req.query.businessId,
        days: req.query.days ?? 30
      });
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Parámetros inválidos' });
      }

      const { businessId, days } = parsed.data;
      const clients = await dataProvider.getInactiveClients({ businessId, days });
      return res.json({ businessId, days, clients });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
