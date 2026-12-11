import { conflict } from '../../shared/errors/app-error.js';
import { toAccountDto, type AccountDto } from '../users/users.dto.js';
import { usersRepository } from '../users/users.repository.js';
import type { RegisterInput } from './auth.schema.js';
import { hashPassword } from './password.js';

/** Crée un compte. Le rôle est IMPOSÉ par le serveur : CLIENT, quoi que contienne la requête. */
export async function register(input: RegisterInput): Promise<AccountDto> {
  if (await usersRepository.emailExists(input.email)) {
    throw conflict('EMAIL_ALREADY_USED', 'Un compte existe déjà avec cette adresse e-mail.');
  }
  const user = await usersRepository.createAccount({
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    phone: input.phone,
    passwordHash: await hashPassword(input.password),
    role: 'CLIENT',
  });
  return toAccountDto(user);
}
