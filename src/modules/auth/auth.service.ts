import { signAccessToken, unauthorized } from '../../shared/auth/tokens.js';
import { conflict } from '../../shared/errors/app-error.js';
import { toAccountDto, type AccountDto } from '../users/users.dto.js';
import { usersRepository } from '../users/users.repository.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { recordFailure, recordSuccess, type LoginAttempt } from './login-guard.js';
import { hashPassword, verifyPassword } from './password.js';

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

/** Hash d'un mot de passe aléatoire : vérifié quand l'e-mail est inconnu, pour que la réponse prenne le même temps. */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(crypto.randomUUID()));

/** UN SEUL message, que le compte existe ou non : la réponse ne permet pas de savoir quels e-mails sont inscrits. */
const invalidCredentials = () => unauthorized('INVALID_CREDENTIALS', 'E-mail ou mot de passe incorrect.');

/** Le blocage (compte ou IP) est vérifié AVANT, par le contrôleur : un compte bloqué n'arrive jamais ici. */
export async function login(input: LoginInput, attempt: LoginAttempt) {
  const user = await usersRepository.findCredentials(input.email);
  // Compte inconnu : on vérifie quand même un hash (même coût Argon2) avant de refuser.
  const valid = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), input.password);
  if (!user || !valid) {
    await recordFailure(attempt);
    throw invalidCredentials();
  }
  await recordSuccess(attempt);
  return signAccessToken(user);
}
