import { notFound } from '../../shared/errors/app-error.js';
import { toPublicUserProfile, type PublicUserProfileDto } from './users.dto.js';
import { usersRepository } from './users.repository.js';

export async function getPublicProfile(userId: string): Promise<PublicUserProfileDto> {
  const row = await usersRepository.findPublicProfile(userId);
  if (!row) throw notFound('USER_NOT_FOUND', "L'utilisateur demandé est introuvable.");
  return toPublicUserProfile(row);
}
