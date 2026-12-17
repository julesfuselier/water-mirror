// Suppression des données personnelles d'un compte (RGPD, page /legal).
// Le compte (e-mail, prénom, rôle) est supprimé ; les profils de douche sont détachés et renommés,
// les mesures restent mais ne sont plus reliées à personne. L'identité de connexion (Supabase Auth)
// est supprimée par l'équipe sur demande : le serveur n'a pas de clé d'administration.

import type { Account } from './auth';
import type { Db } from './db';

export const DELETED_PROFILE_NAME = 'Profil supprimé';
export const DELETED_PROFILE_SHORT = 'Supprime';
export const DELETE_CONFIRMATION = 'SUPPRIMER';

export interface DeletionResult {
  profiles: number;
  feedbacks: number;
}

export async function deleteAccountData(db: Db, account: Pick<Account, 'user_id'>): Promise<DeletionResult> {
  return db.transaction(async (tx) => {
    const [acc] = await tx.query<{ display_name: string; site_id: string | null }>(
      'select display_name, site_id from accounts where user_id = $1 for update',
      [account.user_id],
    );
    const profiles = await tx.query<{ profile_id: string }>(
      `update profiles
          set user_id = null, display_name = $2, short_name = $3, is_active = false, pin_hash = null,
              avatar_items = '{}', avatar_equipped = '{}'
        where user_id = $1
        returning profile_id`,
      [account.user_id, DELETED_PROFILE_NAME, DELETED_PROFILE_SHORT],
    );
    const ids = profiles.map((p) => p.profile_id);
    // free-text opinions may contain personal details: they go with the account
    const feedbacks = ids.length ? await tx.query('delete from feedbacks where profile_id = any($1::text[]) returning feedback_id', [ids]) : [];
    if (acc?.site_id) {
      // the household was named after this person at pairing time ("Foyer de Lilian")
      await tx.query(`update sites set name = 'Foyer' where site_id = $1 and type = 'FOYER' and name = $2`, [acc.site_id, `Foyer de ${acc.display_name}`]);
    }
    await tx.query('delete from accounts where user_id = $1', [account.user_id]);
    return { profiles: ids.length, feedbacks: feedbacks.length };
  });
}
