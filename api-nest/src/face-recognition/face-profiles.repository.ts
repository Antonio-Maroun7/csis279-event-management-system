import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/** A user's face profile as the API returns it (the embedding never leaves the database). */
export interface FaceProfileRecord {
  model: string;
  consentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  /** "sign in with face" is on (migration 016) */
  faceLoginEnabled: boolean;
  /** when it was turned on, null when off */
  faceLoginEnabledAt: Date | null;
}

/** What check_in_by_face() returns. */
export interface FaceCheckInRow {
  registrationId: number;
  distance: number;
}

const COLUMNS = `
  model, consented_at AS "consentedAt",
  created_at AS "createdAt", updated_at AS "updatedAt",
  face_login_enabled AS "faceLoginEnabled", face_login_enabled_at AS "faceLoginEnabledAt"`;

/**
 * pgvector's text format: "[0.0123,-0.0456,...]". Sequelize has no vector type,
 * so the embedding is sent as text and cast with CAST(:embedding AS vector).
 * @param embedding 512 numbers
 * @returns the vector literal
 */
export const toVectorLiteral = (embedding: number[]): string =>
  `[${embedding.map((value) => Number(value).toString()).join(',')}]`;

/**
 * Database access for face_profiles (migration 012). Raw SQL only: the
 * comparison itself is done in the database (match_face, check_in_by_face).
 */
@Injectable()
export class FaceProfilesRepository {
  /**
   * Creates the FaceProfilesRepository; Nest provides the dependencies.
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(private readonly sequelize: Sequelize) {}

  /**
   * @param userId the user
   * @returns their face profile (without the embedding), or undefined
   */
  async findByUserId(userId: number): Promise<FaceProfileRecord | undefined> {
    const rows = await this.sequelize.query<FaceProfileRecord>(
      `SELECT ${COLUMNS} FROM public.face_profiles WHERE user_id = :userId`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    return rows[0];
  }

  /**
   * Saves the user's embedding, replacing the previous one.
   * @param userId the user
   * @param embedding 512 numbers of length 1 (the database CHECK refuses others)
   * @returns the saved profile
   */
  async save(userId: number, embedding: number[]): Promise<FaceProfileRecord> {
    const rows = await this.sequelize.query<FaceProfileRecord>(
      `INSERT INTO public.face_profiles (user_id, embedding, consented_at)
       VALUES (:userId, CAST(:embedding AS vector), NOW())
       ON CONFLICT (user_id) DO UPDATE
         SET embedding = EXCLUDED.embedding, consented_at = EXCLUDED.consented_at
       RETURNING ${COLUMNS}`,
      {
        replacements: { userId, embedding: toVectorLiteral(embedding) },
        type: QueryTypes.SELECT,
      },
    );
    return rows[0];
  }

  /**
   * @param userId the user
   * @returns true when a profile was deleted, false when there was none
   */
  async remove(userId: number): Promise<boolean> {
    const rows = await this.sequelize.query<{ userId: number }>(
      `DELETE FROM public.face_profiles WHERE user_id = :userId
       RETURNING user_id AS "userId"`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    return rows.length > 0;
  }

  /**
   * Turns "sign in with face" on or off for a user who enrolled a face.
   * (The database turns it off by itself when the face is replaced.)
   * @param userId the user
   * @param enabled on or off
   * @returns the updated profile, or undefined when the user has no face profile
   */
  async setFaceLogin(
    userId: number,
    enabled: boolean,
  ): Promise<FaceProfileRecord | undefined> {
    const rows = await this.sequelize.query<FaceProfileRecord>(
      `UPDATE public.face_profiles
       SET face_login_enabled = :enabled,
           face_login_enabled_at = CASE WHEN :enabled THEN NOW() END
       WHERE user_id = :userId
       RETURNING ${COLUMNS}`,
      { replacements: { userId, enabled }, type: QueryTypes.SELECT },
    );
    return rows[0];
  }

  /**
   * For the server logs only (FACE_LOGIN_DEBUG): the cosine distance between
   * a photo and the enrolled face of that email's account, when face sign-in
   * is on. Never sent to the client.
   * @param email the email typed on the login page
   * @param embedding the embedding of the photo
   * @returns the distance, or null when there is no such face profile
   */
  async faceLoginDistance(
    email: string,
    embedding: number[],
  ): Promise<number | null> {
    const row = await this.sequelize.query<{ distance: number }>(
      `SELECT (f.embedding <=> CAST(:embedding AS vector))::float8 AS distance
       FROM public.users u
       JOIN public.face_profiles f ON f.user_id = u.id
       WHERE lower(u.email) = lower(btrim(:email)) AND f.face_login_enabled`,
      {
        replacements: { email, embedding: toVectorLiteral(embedding) },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row ? Number(row.distance) : null;
  }

  /**
   * 1:1 face verification for "sign in with face" (SQL verify_face_login,
   * migration 016): compares only with the enrolled face of THAT email's
   * account, only when face sign-in is on.
   * @param email the email typed on the login page
   * @param embedding the embedding of the photo
   * @param maxDistance the largest cosine distance accepted (0.30 frontal)
   * @returns the user id, or null for every failure (without saying which)
   */
  async verifyFaceLogin(
    email: string,
    embedding: number[],
    maxDistance: number,
  ): Promise<number | null> {
    const row = await this.sequelize.query<{ userId: number | null }>(
      `SELECT public.verify_face_login(:email, CAST(:embedding AS vector), :maxDistance) AS "userId"`,
      {
        replacements: {
          email,
          embedding: toVectorLiteral(embedding),
          maxDistance,
        },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row?.userId ?? null;
  }

  /**
   * Marks a liveness challenge as used (SQL face_login_challenge_use).
   * @param jti the challenge id (uuid from its token)
   * @param expiresAt when the challenge token expires (the row can go then)
   * @returns true the first time, false for a replay
   */
  async useChallenge(jti: string, expiresAt: Date): Promise<boolean> {
    const row = await this.sequelize.query<{ used: boolean }>(
      'SELECT public.face_login_challenge_use(CAST(:jti AS uuid), :expiresAt) AS used',
      {
        replacements: { jti, expiresAt: expiresAt.toISOString() },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row?.used === true;
  }

  /**
   * Finds the attendee of the event whose face is closest, and checks their
   * ticket in (SQL function check_in_by_face, migration 012).
   * @param eventId the event at whose door the photo was taken
   * @param embedding the embedding of the photo
   * @returns the registration checked in and the cosine distance (0 = identical)
   * @throws DatabaseError EM404 (nobody matches) / EM409 (two lookalikes, already
   *   checked in, cancelled...) turned into NOT_FOUND / CONFLICT by SequelizeExceptionFilter
   */
  async checkInByFace(
    eventId: number,
    embedding: number[],
  ): Promise<FaceCheckInRow> {
    const row = await this.sequelize.query<FaceCheckInRow>(
      `SELECT registration_id AS "registrationId", distance
       FROM public.check_in_by_face(:eventId, CAST(:embedding AS vector))`,
      {
        replacements: { eventId, embedding: toVectorLiteral(embedding) },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row!;
  }
}
