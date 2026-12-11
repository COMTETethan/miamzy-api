import type { UserPrincipal as Principal } from '../../shared/auth/principal.js';
import { notFound } from '../../shared/errors/app-error.js';
import { toAccountDto, toPublicUserProfile, type AccountDto, type PublicUserProfileDto } from './users.dto.js';
import { usersRepository } from './users.repository.js';
import type { UpdateProfileInput } from './users.schema.js';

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

/** Modifie SON profil : l'identifiant vient du jeton, les champs modifiables sont recopiés un par un. */
export async function updateMyProfile(principal: Principal, input: UpdateProfileInput): Promise<AccountDto> {
  const data = { firstName: input.firstName, lastName: input.lastName, phone: input.phone };
  return toAccountDto(await usersRepository.updateProfile(principal.userId, data));
}
