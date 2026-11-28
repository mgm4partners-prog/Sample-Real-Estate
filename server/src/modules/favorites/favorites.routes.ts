import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, validate } from '../../middleware';
import * as controller from './favorites.controller';
import { addFavoriteSchema, favoritePropertyParams, listFavoritesQuery } from './favorites.schemas';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listFavoritesQuery }), asyncHandler(controller.list));
router.get('/ids', asyncHandler(controller.ids));
router.post('/', validate({ body: addFavoriteSchema }), asyncHandler(controller.add));
router.delete('/:propertyId', validate({ params: favoritePropertyParams }), asyncHandler(controller.remove));

export default router;
