import type { Principal } from '../../shared/auth/principal.js';
import { notFound } from '../../shared/errors/app-error.js';
import { toAccountDto, toPublicUserProfile, type AccountDto, type PublicUserProfileDto } from './users.dto.js';
import { usersRepository } from './users.repository.js';

const userNotFound = () => notFound('USER_NOT_FOUND', "L'utilisateur demandé est introuvable.");

/** Son propre profil, ou n'importe lequel pour un admin. Le profil d'un autre : 404, comme un profil inexistant. */
export async function getPublicProfile(principal: Principal, userId: string): Promise<PublicUserProfileDto> {
  if (principal.role !== 'ADMIN' && principal.userId !== userId) throw userNotFound();
  const row = await usersRepository.findPublicProfile(userId);
  if (!row) throw userNotFound();
  return toPublicUserProfile(row);
}

/** « Mon compte » : l'identifiant vient du jeton, il n'y a rien à deviner dans l'URL. */
export async function getMyAccount(principal: Principal): Promise<AccountDto> {
  const row = await usersRepository.findAccount(principal.userId);
  if (!row) throw userNotFound();
  return toAccountDto(row);
}
